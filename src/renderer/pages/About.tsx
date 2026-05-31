import { Code2, ExternalLink, Globe, Heart, Info, Mail, Phone, ShieldCheck, User } from "lucide-react";
import type React from "react";
import { memo, useMemo } from "react";
import { createTranslator } from "../../lib/lang";
import { useUiStore } from "../stores/uiStore";

const AboutPage: React.FC = () => {
	const uiLanguage = useUiStore((state) => state.uiLanguage);
	const t = useMemo(() => createTranslator(uiLanguage), [uiLanguage]);

	return (
		<div className="mx-auto max-w-4xl space-y-8 pb-12">
			{/* Hero Section */}
			<div className="relative overflow-hidden rounded-3xl bg-linear-to-br from-main to-[#8b5cf6] p-8 text-white shadow-2xl md:p-12">
				<div className="relative z-10 flex flex-col items-center gap-8 md:flex-row">
					<div className="rounded-2xl bg-white/20 p-6 shadow-inner backdrop-blur-md">
						<Info size={48} className="text-white" />
					</div>
					<div className="text-right">
						<h1 className="mb-2 font-bold text-4xl text-white! tracking-tight md:text-5xl">{t("aboutPage.title")}</h1>
						<p className="font-medium text-indigo-100 text-lg md:text-xl">{t("aboutPage.subtitle")}</p>
						<div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 font-semibold text-xs uppercase tracking-wider backdrop-blur-sm">
							{t("common.version")} : {import.meta.env.VITE_APP_VERSION}
						</div>
					</div>
				</div>
				{/* Decorative elements */}
				<div className="absolute -top-24 -right-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
				<div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-indigo-900/20 blur-3xl" />
			</div>

			<div className="grid grid-cols-1 gap-6 md:grid-cols-2">
				{/* Features Card */}
				<div className="group rounded-2xl border border-[#2a2a35] bg-main-black p-6 shadow-lg transition hover:border-main/50">
					<div className="mb-6 flex items-center gap-3">
						<div className="rounded-lg bg-indigo-500/10 p-2 text-indigo-400 transition-transform group-hover:scale-110">
							<ShieldCheck size={24} />
						</div>
						<h2 className="font-bold text-white text-xl">{t("aboutPage.missionTitle")}</h2>
					</div>
					<p className="text-[#9ca3af] leading-relaxed">{t("aboutPage.missionText")}</p>
				</div>

				{/* Support Card */}
				<div className="group rounded-2xl border border-[#2a2a35] bg-main-black p-6 shadow-lg transition hover:border-[#22c55e]/50">
					<div className="mb-6 flex items-center gap-3">
						<div className="rounded-lg bg-green-500/10 p-2 text-green-400 transition-transform group-hover:scale-110">
							<Heart size={24} />
						</div>
						<h2 className="font-bold text-white text-xl">{t("aboutPage.supportTitle")}</h2>
					</div>
					<p className="mb-4 text-[#9ca3af] leading-relaxed">{t("aboutPage.supportText")}</p>
					<div className="space-y-3">
						<div
							className="flex cursor-pointer items-center gap-3 text-gray-400 text-sm transition hover:text-[#22c55e]"
							title="تم البرمجه بواسطة"
						>
							<User size={16} />
							<span dir="ltr">Mustapha Othman</span>
						</div>
						<a
							href="tel:+201272797670"
							className="flex items-center gap-3 text-gray-400 text-sm transition hover:text-[#22c55e]"
							title="تواصل معنا عبر الهاتف"
						>
							<Phone size={16} />
							<span dir="ltr">+20 127 279 7670</span>
						</a>
						<a
							href="mailto:falcon.horizon52@gmail.com"
							className="flex items-center gap-3 text-gray-400 text-sm transition hover:text-[#22c55e]"
							title="تواصل معنا عبر البريد"
						>
							<Mail size={16} />
							<span>falcon.horizon52@gmail.com</span>
						</a>
						<a
							href="https://devmustapha.vercel.app"
							target="_blank"
							rel="noopener noreferrer"
							className="flex items-center gap-3 text-gray-400 text-sm transition hover:text-[#22c55e]"
							title="زيارة موقعنا"
						>
							<Globe size={16} />
							<span>devmustapha.vercel.app</span>
						</a>
					</div>
				</div>
			</div>

			{/* Developer Section */}
			<div className="rounded-2xl border border-[#2a2a35] bg-main-black p-1 shadow-lg">
				<div className="flex flex-col items-center justify-between gap-6 border-[#2a2a35] border-b p-6 md:flex-row md:p-8">
					<div className="flex items-center gap-4">
						<div className="rounded-xl bg-[#2a2a35] p-3">
							<Code2 size={24} className="text-white" />
						</div>
						<div>
							<h3 className="font-bold text-lg text-white">{t("aboutPage.craftedBy")}</h3>
							<p className="text-[#6b7280] text-sm italic">{t("aboutPage.devQuote")}</p>
						</div>
					</div>
					<div className="flex gap-4">
						<a
							href="https://devmustapha.vercel.app"
							target="_blank"
							rel="noopener noreferrer"
							className="flex items-center gap-2 rounded-lg border border-[#3f3f4e] bg-[#2a2a35] px-4 py-2 font-semibold text-sm text-white transition hover:bg-[#32323d]"
						>
							<Globe size={16} />
							<span>{t("aboutPage.portfolio")}</span>
							<ExternalLink size={14} className="opacity-50" />
						</a>
					</div>
				</div>
				<div className="flex justify-center px-6 py-4 font-bold text-[#4b5563] text-[10px] uppercase tracking-[0.2em]">
					{t("aboutPage.rights")}
				</div>
			</div>
		</div>
	);
};

export default memo(AboutPage);
