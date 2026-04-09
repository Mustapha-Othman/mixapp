import {
	Code2,
	ExternalLink,
	Globe,
	Heart,
	Info,
	Mail,
	Phone,
	ShieldCheck,
	User,
} from "lucide-react";
import type React from "react";
import { memo, useMemo } from "react";
import { createTranslator } from "../../lib/lang";
import { useUiStore } from "../stores/uiStore";

const AboutPage: React.FC = () => {
	const uiLanguage = useUiStore((state) => state.uiLanguage);
	const t = useMemo(() => createTranslator(uiLanguage), [uiLanguage]);

	return (
		<div className="max-w-4xl mx-auto space-y-8 pb-12">
			{/* Hero Section */}
			<div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#6366f1] to-[#8b5cf6] p-8 md:p-12 text-white shadow-2xl">
				<div className="relative z-10 flex flex-col md:flex-row items-center gap-8">
					<div className="bg-white/20 backdrop-blur-md p-6 rounded-2xl shadow-inner">
						<Info size={48} className="text-white" />
					</div>
					<div className="text-right">
						<h1 className="text-4xl text-white! md:text-5xl font-bold tracking-tight mb-2">
							{t("aboutPage.title")}
						</h1>
						<p className="text-lg md:text-xl text-indigo-100 font-medium">
							{t("aboutPage.subtitle")}
						</p>
						<div className="mt-4 inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-sm rounded-full text-xs font-semibold uppercase tracking-wider border border-white/20">
							{t("common.version")} : {import.meta.env.VITE_APP_VERSION}
						</div>
					</div>
				</div>
				{/* Decorative elements */}
				<div className="absolute -top-24 -right-24 w-64 h-64 bg-white/10 rounded-full blur-3xl" />
				<div className="absolute -bottom-24 -left-24 w-64 h-64 bg-indigo-900/20 rounded-full blur-3xl" />
			</div>

			<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
				{/* Features Card */}
				<div className="bg-[#1a1a1f] border border-[#2a2a35] rounded-2xl p-6 shadow-lg transition hover:border-[#6366f1]/50 group">
					<div className="flex items-center gap-3 mb-6">
						<div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400 group-hover:scale-110 transition-transform">
							<ShieldCheck size={24} />
						</div>
						<h2 className="text-xl font-bold text-white">
							{t("aboutPage.missionTitle")}
						</h2>
					</div>
					<p className="text-[#9ca3af] leading-relaxed">
						{t("aboutPage.missionText")}
					</p>
				</div>

				{/* Support Card */}
				<div className="bg-[#1a1a1f] border border-[#2a2a35] rounded-2xl p-6 shadow-lg transition hover:border-[#22c55e]/50 group">
					<div className="flex items-center gap-3 mb-6">
						<div className="p-2 bg-green-500/10 rounded-lg text-green-400 group-hover:scale-110 transition-transform">
							<Heart size={24} />
						</div>
						<h2 className="text-xl font-bold text-white">
							{t("aboutPage.supportTitle")}
						</h2>
					</div>
					<p className="text-[#9ca3af] leading-relaxed mb-4">
						{t("aboutPage.supportText")}
					</p>
					<div className="space-y-3">
						<div
							className="flex items-center gap-3 text-sm text-gray-400 hover:text-[#22c55e] transition cursor-pointer"
							title="تم البرمجه بواسطة"
						>
							<User size={16} />
							<span dir="ltr">Mustapha Othman</span>
						</div>
						<a
							href="tel:+201272797670"
							className="flex items-center gap-3 text-sm text-gray-400 hover:text-[#22c55e] transition"
							title="تواصل معنا عبر الهاتف"
						>
							<Phone size={16} />
							<span dir="ltr">+20 127 279 7670</span>
						</a>
						<a
							href="mailto:falcon.horizon52@gmail.com"
							className="flex items-center gap-3 text-sm text-gray-400 hover:text-[#22c55e] transition"
							title="تواصل معنا عبر البريد"
						>
							<Mail size={16} />
							<span>falcon.horizon52@gmail.com</span>
						</a>
						<a
							href="https://devmustapha.vercel.app"
							target="_blank"
							rel="noopener noreferrer"
							className="flex items-center gap-3 text-sm text-gray-400 hover:text-[#22c55e] transition"
							title="زيارة موقعنا"
						>
							<Globe size={16} />
							<span>devmustapha.vercel.app</span>
						</a>
					</div>
				</div>
			</div>

			{/* Developer Section */}
			<div className="bg-[#1a1a1f] border border-[#2a2a35] rounded-2xl p-1 shadow-lg">
				<div className="p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6 border-b border-[#2a2a35]">
					<div className="flex items-center gap-4">
						<div className="bg-[#2a2a35] p-3 rounded-xl">
							<Code2 size={24} className="text-white" />
						</div>
						<div>
							<h3 className="text-lg font-bold text-white">
								{t("aboutPage.craftedBy")}
							</h3>
							<p className="text-[#6b7280] text-sm italic">
								{t("aboutPage.devQuote")}
							</p>
						</div>
					</div>
					<div className="flex gap-4">
						<a
							href="https://devmustapha.vercel.app"
							target="_blank"
							rel="noopener noreferrer"
							className="flex items-center gap-2 px-4 py-2 bg-[#2a2a35] hover:bg-[#32323d] text-white rounded-lg transition text-sm font-semibold border border-[#3f3f4e]"
						>
							<Globe size={16} />
							<span>{t("aboutPage.portfolio")}</span>
							<ExternalLink size={14} className="opacity-50" />
						</a>
					</div>
				</div>
				<div className="px-6 py-4 flex justify-center text-[10px] text-[#4b5563] uppercase tracking-[0.2em] font-bold">
					{t("aboutPage.rights")}
				</div>
			</div>
		</div>
	);
};

export default memo(AboutPage);
