import type { Request, Response } from "express";
import { Types } from "mongoose";
import * as M from "../models/index.js";
import { scope } from "../middleware/auth.js";
import { visibleLeadIds } from "./common.js";

export async function analytics(req: Request, res: Response) {
  const filter = {
    workspace: new Types.ObjectId(req.auth.workspace),
    ...(req.auth.role === "rep"
      ? { assignee: new Types.ObjectId(req.auth.user) }
      : {}),
  };
  const taskFilter = { ...filter };
  const ids = req.auth.role === "rep" ? await visibleLeadIds(req) : null;
  const execFilter = {
    workspace: filter.workspace,
    ...(ids ? { lead: { $in: ids } } : {}),
  };
  const [
    pipeline,
    bySource,
    trend,
    performance,
    totals,
    taskStats,
    executionStats,
  ] = await Promise.all([
    M.Lead.aggregate([
      { $match: filter },
      {
        $group: {
          _id: "$stage",
          count: { $sum: 1 },
          value: { $sum: "$budgetCents" },
        },
      },
    ]),
    M.Lead.aggregate([
      { $match: filter },
      { $group: { _id: "$source", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    M.Lead.aggregate([
      { $match: filter },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          leads: { $sum: 1 },
          qualified: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$stage",
                    ["Qualified", "Proposal", "Negotiation", "Won"],
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    M.Lead.aggregate([
      { $match: filter },
      {
        $group: {
          _id: "$assignee",
          leads: { $sum: 1 },
          won: { $sum: { $cond: [{ $eq: ["$stage", "Won"] }, 1, 0] } },
          value: {
            $sum: { $cond: [{ $eq: ["$stage", "Won"] }, "$budgetCents", 0] },
          },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "person",
        },
      },
      {
        $project: {
          leads: 1,
          won: 1,
          value: 1,
          name: { $arrayElemAt: ["$person.name", 0] },
          color: { $arrayElemAt: ["$person.color", 0] },
        },
      },
    ]),
    M.Lead.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          new: { $sum: { $cond: [{ $eq: ["$stage", "New"] }, 1, 0] } },
          qualified: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$stage",
                    ["Qualified", "Proposal", "Negotiation", "Won"],
                  ],
                },
                1,
                0,
              ],
            },
          },
          won: { $sum: { $cond: [{ $eq: ["$stage", "Won"] }, 1, 0] } },
          pipelineValue: {
            $sum: {
              $cond: [{ $in: ["$stage", ["Won", "Lost"]] }, 0, "$budgetCents"],
            },
          },
          avgResponseMs: {
            $avg: {
              $cond: [
                { $ifNull: ["$firstResponseAt", false] },
                { $subtract: ["$firstResponseAt", "$createdAt"] },
                null,
              ],
            },
          },
        },
      },
    ]),
    M.FollowUpTask.aggregate([
      { $match: taskFilter },
      { $group: { _id: "$completed", count: { $sum: 1 } } },
    ]),
    M.WorkflowExecution.aggregate([
      { $match: execFilter },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);
  res.json({
    pipeline,
    bySource,
    trend,
    performance,
    totals: totals[0] || {
      total: 0,
      new: 0,
      qualified: 0,
      won: 0,
      pipelineValue: 0,
      avgResponseMs: 0,
    },
    taskStats,
    executionStats,
  });
}

export async function dashboard(req: Request, res: Response) {
  const [recent, activities, due, executions] = await Promise.all([
    M.Lead.find(scope(req))
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("assignee", "name color"),
    M.LeadActivity.find({
      workspace: req.auth.workspace,
      ...(req.auth.role === "rep"
        ? { lead: { $in: await visibleLeadIds(req) } }
        : {}),
    })
      .sort({ createdAt: -1 })
      .limit(6)
      .populate("lead", "name company"),
    M.FollowUpTask.countDocuments({
      ...scope(req),
      completed: false,
      dueAt: { $lte: new Date(Date.now() + 86_400_000) },
    }),
    M.WorkflowExecution.find({
      workspace: req.auth.workspace,
      ...(req.auth.role === "rep"
        ? { lead: { $in: await visibleLeadIds(req) } }
        : {}),
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("workflow", "name")
      .populate("lead", "name"),
  ]);
  res.json({ recent, activities, due, executions });
}
