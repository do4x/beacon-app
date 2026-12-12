import Link from "next/link";
import { Icon } from "./Icon.tsx";

/** Round "←" button back to the dashboard (/). */
export function HomeButton({ title = "Dashboard", className = "" }: { title?: string; className?: string }) {
  return (
    <Link href="/" title={title} aria-label={title}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sunk text-lg leading-none text-fg hover:bg-sunk/70 ${className}`}>
      <Icon name="left" size={18} />
    </Link>
  );
}
