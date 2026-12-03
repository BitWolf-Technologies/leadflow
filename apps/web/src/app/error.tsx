"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="entry">
      <div className="entry-card">
        <h1>Something interrupted your workspace.</h1>
        <p>Your saved records are safe. Try loading this page again.</p>
        <button className="btn btn-primary" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
