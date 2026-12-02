"use client";

import { motion } from "framer-motion";

export function Footer() {
	return (
		<div className="bg-background text-white px-[15px] js-footer-bar [&amp;.is-grayed]:brightness-50 transition-all duration-1000 overflow-hidden">
			<div className="py-[100px] md:py-[200px] grid grid-cols-12 gap-x-[15px] gap-y-[30px]">
				<motion.div
					initial={{ opacity: 0, y: 30, filter: "blur(10px)" }}
					whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
					viewport={{ once: true, margin: "-100px" }}
					transition={{ duration: 0.8, ease: "easeOut" }}
					className="col-span-10 col-start-2 text-center text-[64px] uppercase"
				>
					Let's Build Something That Serves an Entire Industry
				</motion.div>
				<motion.div
					initial={{ opacity: 0, y: 20 }}
					whileInView={{ opacity: 1, y: 0 }}
					viewport={{ once: true, margin: "-50px" }}
					transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
					className="col-span-12 flex justify-center underline text-accent text-[24px]"
				>
					<a
						href="mailto:info@lokibots.com"
						className="relative block group overflow-hidden will-change-transform Xpr-4"
						target="_blank"
						rel="noopener"
					>
						<span className="text-accent flex gap-x-1 transition-all duration-700 ease-custom-text-links lg:group-hover:-translate-y-full">
							Don't be shy, contact us now
						</span>
						<span className="text-accent flex gap-x-1 transition-all duration-700 ease-custom-text-links absolute top-0 left-0 translate-y-full w-full lg:group-hover:translate-y-0 underline">
							Don't be shy, contact us now →
						</span>
					</a>
				</motion.div>
			</div>
			<motion.a
				href="/"
				initial={{ opacity: 0, y: 50 }}
				whileInView={{ opacity: 1, y: 0 }}
				viewport={{ once: true, margin: "-50px" }}
				transition={{ duration: 1, ease: "easeOut" }}
				className="block w-full max-w-md mx-auto"
				aria-label="Back to top"
				onClick={(e) => {
					e.preventDefault();
					window.scrollTo({ top: 0, behavior: "smooth" });
				}}
			>
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img
					src="/images/lokibots-logo-white.svg"
					alt="LokiBots"
					width={280}
					height={128}
					className="w-full h-auto"
				/>
			</motion.a>
			<div className="flex justify-between py-[15px]" id="end-of-page">
				<div className=""> © 2026</div>
				<div className="flex gap-x-1">
					By (
					<a
						href="https://www.lokibots.ai/"
						className="relative block group overflow-hidden will-change-transform Xpr-4"
						target="_blank"
						rel="noopener"
					>
						<span className="flex gap-x-1 transition-all duration-700 ease-custom-text-links lg:group-hover:-translate-y-full">
							LokiBots
						</span>
						<span className="flex gap-x-1 transition-all duration-700 ease-custom-text-links absolute top-0 left-0 translate-y-full w-full lg:group-hover:translate-y-0">
							LokiBots
						</span>
					</a>
					)
				</div>
			</div>
		</div>
	);
}
