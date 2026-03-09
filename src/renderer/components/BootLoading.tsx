import { Loader2 } from "lucide-react";

type BootLoadingProps = {
	message: string;
};

export default function BootLoading({ message }: BootLoadingProps) {
	return (
		<div className="flex min-h-screen items-center justify-center bg-[#0f0f10] text-[#f1f1f3]">
			<div className="flex items-center gap-2 text-sm text-[#6b7280]">
				<Loader2 className="h-4 w-4 animate-spin" />
				{message}
			</div>
		</div>
	);
}
