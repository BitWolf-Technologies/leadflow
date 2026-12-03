import Link from "next/link";
export default function NotFound() {
  return (
    <main className="entry">
      <div className="entry-card">
        <h1>This page took a wrong turn.</h1>
        <p>Head back to your workspace to continue.</p>
        <Link href="/" className="btn btn-primary">
          Open LeadFlow
        </Link>
      </div>
    </main>
  );
}
