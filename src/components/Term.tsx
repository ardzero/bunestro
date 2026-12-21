import { cn } from "@/lib/utils";
import { CheckIcon, CopyIcon } from "@solar-icons/react/bold-duotone";
import { Button } from "@/components/ui/button";
import { useState } from "react";

type TTerm = {
	className?: string;
};

export function Term({ className }: TTerm) {
	const [copied, setCopied] = useState(false);

	const handleCopy = async () => {
		await navigator.clipboard.writeText("bun create bunestro@latest ");
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	return (
		<div className={cn("flex items-center gap-1", className)}>
			<code className="flex h-9 items-center rounded-2xl border bg-muted/50 px-4 text-sm">
				bun create bunestro@latest
			</code>
			<Button size="icon-lg" onClick={handleCopy} aria-label={copied ? "Copied" : "Copy command"}>
				<div className="relative h-4 w-4">
					<CopyIcon
						className={`absolute inset-0 size-4 transition-all duration-200 ${
							copied ? "scale-50 rotate-90 opacity-0" : "scale-100 rotate-0 opacity-100"
						}`}
					/>
					<CheckIcon
						className={`absolute inset-0 size-4 transition-all duration-200 ${
							copied ? "scale-100 rotate-0 opacity-100" : "scale-50 -rotate-90 opacity-0"
						}`}
					/>
				</div>
			</Button>
		</div>
	);
}
