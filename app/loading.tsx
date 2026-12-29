import { LoopLoader } from "@/components/LoopLoader";

export default function Loading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <LoopLoader size="lg" label="Opening LendLoop…" />
    </div>
  );
}
