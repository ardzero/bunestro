import * as React from "react";
import { LaptopIcon, MoonIcon, SunIcon } from "@solar-icons/react/bold-duotone";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const buttonClassName =
	"relative z-10 flex flex-col items-center justify-between p-2 hover:text-accent-foreground cursor-pointer transition-colors";

// `absolute` drops RadioGroupItem's `relative`, which otherwise overrides sr-only and pushes the icon down.
const radioClassName = "sr-only absolute";

type Theme = "light" | "dark" | "system";

const themeListeners = new Set<() => void>();

const getStoredTheme = (): Theme => {
	const stored = localStorage.getItem("theme");
	return stored === "light" || stored === "dark" ? stored : "system";
};

const subscribeTheme = (callback: () => void) => {
	themeListeners.add(callback);
	return () => {
		themeListeners.delete(callback);
	};
};

const setThemeState = (nextTheme: Theme) => {
	localStorage.setItem("theme", nextTheme);
	for (const listener of themeListeners) {
		listener();
	}
};

export function ModeToggle({
	className,
	iconClassName,
}: {
	className?: string;
	iconClassName?: string;
}) {
	const theme = React.useSyncExternalStore(subscribeTheme, getStoredTheme, () => "system" as const);

	React.useEffect(() => {
		const isDark =
			theme === "dark" ||
			(theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
		document.documentElement.classList[isDark ? "add" : "remove"]("dark");
		document.documentElement.style.colorScheme = isDark ? "dark" : "light";
	}, [theme]);

	const handleValueChange = (value: unknown) => {
		if (value === "light" || value === "dark" || value === "system") {
			setThemeState(value);
		}
	};

	const getPosition = () => {
		switch (theme) {
			case "light":
				return "0%";
			case "dark":
				return "100%";
			case "system":
				return "200%";
			default:
				return "200%";
		}
	};

	return (
		<TooltipProvider>
			<RadioGroup
				value={theme}
				onValueChange={handleValueChange}
				className={cn(
					"relative flex w-fit gap-0 overflow-hidden rounded-md bg-popover backdrop-blur-2xl",
					className,
				)}
			>
				{/* Animated background indicator */}
				<div
					className="absolute inset-y-0 w-[33.333%] bg-foreground/10 transition-transform duration-300 ease-in-out"
					style={{ transform: `translateX(${getPosition()})` }}
				/>
				{/* disableHoverablePopup: the opening popup overlaps the icons and would steal their pointer cursor */}
				<Tooltip disableHoverablePopup>
					<TooltipTrigger
						render={
							<Label
								htmlFor="light"
								className={buttonClassName}
								onClick={() => setThemeState("light")}
							/>
						}
					>
						<RadioGroupItem
							value="light"
							id="light"
							className={radioClassName}
							aria-label="light theme"
						/>
						<SunIcon className={cn("size-4", iconClassName)} />
					</TooltipTrigger>
					<TooltipContent side="bottom">
						<p>Light</p>
					</TooltipContent>
				</Tooltip>

				<Tooltip disableHoverablePopup>
					<TooltipTrigger
						render={
							<Label
								htmlFor="dark"
								className={buttonClassName}
								onClick={() => setThemeState("dark")}
							/>
						}
					>
						<RadioGroupItem
							value="dark"
							id="dark"
							className={radioClassName}
							aria-label="dark theme"
						/>
						<MoonIcon className={cn("size-4", iconClassName)} />
					</TooltipTrigger>
					<TooltipContent side="bottom">
						<p>Dark</p>
					</TooltipContent>
				</Tooltip>

				<Tooltip disableHoverablePopup>
					<TooltipTrigger
						render={
							<Label
								htmlFor="system"
								className={buttonClassName}
								onClick={() => setThemeState("system")}
							/>
						}
					>
						<RadioGroupItem
							value="system"
							id="system"
							className={radioClassName}
							aria-label="system theme"
						/>
						<LaptopIcon className={cn("size-4", iconClassName)} />
					</TooltipTrigger>
					<TooltipContent side="bottom">
						<p>System</p>
					</TooltipContent>
				</Tooltip>
			</RadioGroup>
		</TooltipProvider>
	);
}
