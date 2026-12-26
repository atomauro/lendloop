export function SetupNotice() {
  return (
    <div className="rounded-xl border border-clay/30 bg-white p-5 text-sm">
      <p className="font-medium">LendLoop is not connected yet.</p>
      <p className="mt-1 text-ink/70">
        Add the Clerk and Convex values from <code>.env.example</code> to <code>.env.local</code> and restart the app.
      </p>
    </div>
  );
}
