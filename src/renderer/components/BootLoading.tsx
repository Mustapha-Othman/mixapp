import { Loader2 } from "lucide-react";

type BootLoadingProps = {
	message: string;
};

export default function BootLoading({ message }: BootLoadingProps) {
	return (
		<div className="flex min-h-screen w-full! items-center justify-center bg-[#0f0f10] appbg text-[#f1f1f3] dark:bg-black dark:text-white">
			<div className="flex items-center gap-2 text-xl flex-col">
				<Loader2 className="h-14 w-14 font-extrabold stroke-2 animate-spin" />
				{message}
			</div>
		</div>
	);
}
