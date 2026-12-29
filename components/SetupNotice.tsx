export function SetupNotice() {
  return (
    <div className="surface p-5 text-sm">
      <p className="label text-acc">Setup pending</p>
      <p className="mt-2 font-display text-2xl">LendLoop is not connected yet.</p>
      <p className="mt-1 text-ink-2">
        Add the Clerk and Convex values from <code className="font-mono text-xs">.env.example</code> to{" "}
        <code className="font-mono text-xs">.env.local</code> and restart the app.
      </p>
    </div>
  );
}
