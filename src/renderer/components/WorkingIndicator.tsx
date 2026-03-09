import { Loader2 } from "lucide-react";

type WorkingIndicatorProps = {
	message: string;
};

export default function WorkingIndicator({ message }: WorkingIndicatorProps) {
	return (
		<div className="fixed bottom-5 right-5 z-65 flex items-center gap-2 rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-3 py-2 text-xs text-[#9ca3af]">
			<Loader2 className="h-3.5 w-3.5 animate-spin" />
			{message}
		</div>
	);
}
