import { useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { STORAGE_KEY } from "@/lib/storage";

export function DefaultCatchBoundary({ error }) {
  const router = useRouter();
  const startOver = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    window.location.assign("/");
  };
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-3 py-24 text-center">
      <p className="font-heading text-[18px] font-semibold">Something went wrong</p>
      <p className="text-[12.5px] text-muted-foreground">{error?.message || "Unknown error"}</p>
      <div className="mt-2 flex gap-2">
        <Button variant="outline" onClick={() => router.invalidate()}>
          Try again
        </Button>
        <Button onClick={startOver}>Reset the simulation</Button>
      </div>
    </div>
  );
}
