"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="stack">
      <h1>Something went wrong</h1>
      <p>Your bookings are still saved. Try again.</p>
      <button className="btn" type="button" onClick={() => reset()}>
        Try again
      </button>
    </div>
  );
}
