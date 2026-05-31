import { Loader2 } from "lucide-react";

type BootLoadingProps = {
	message: string;
};

export default function BootLoading({ message }: BootLoadingProps) {
	return (
		<div className="appbg flex min-h-screen w-full! items-center justify-center bg-[#0f0f10] text-[#f1f1f3] dark:bg-black dark:text-white">
			<div className="flex flex-col items-center gap-2 text-xl">
				<Loader2 className="h-14 w-14 animate-spin stroke-2 font-extrabold" />
				{message}
			</div>
		</div>
	);
}
