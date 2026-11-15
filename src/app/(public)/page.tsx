import Image from "next/image";
import Link from "next/link";
import { getSignedInUser } from "@/lib/session";

const NAV = ["Home", "For Patients", "For Doctors", "Contact"];

export default async function HomePage() {
  const user = await getSignedInUser();

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="relative z-10 flex h-[98px] shrink-0 items-center justify-between rounded-[16px] bg-white px-[24px] drop-shadow-[0_4px_20.9px_rgba(0,0,0,0.25)] md:px-[48px]">
        <Link href="/" aria-label="CrossDx home">
          <Image src="/crossdx-logo.png" alt="CrossDx" width={219} height={73} priority />
        </Link>
        <nav aria-label="Main" className="hidden h-full items-center gap-[36px] lg:flex">
          {NAV.map((item, index) => (
            <Link
              key={item}
              href="/"
              aria-current={index === 0 ? "page" : undefined}
              className={`relative flex h-[96px] items-center text-[15px] ${
                index === 0 ? "font-semibold text-[#015dd7]" : "font-medium text-[#596271] hover:text-ink"
              }`}
            >
              {item}
              {index === 0 && <span className="absolute inset-x-0 bottom-[36.5px] h-[3px] rounded-[2px] bg-[#015dd7]" />}
            </Link>
          ))}
        </nav>
        <div className="flex justify-end lg:w-[280px]">
          <Link
            href={user ? "/portal" : "/log-in"}
            className="flex h-[42px] items-center justify-center rounded-[8px] border border-link bg-brand-blue px-[20px] text-[14px] font-semibold text-white hover:bg-[#0050bd]"
          >
            {user ? "My portal" : "Log in"}
          </Link>
        </div>
      </header>

      <main className="flex min-h-[560px] flex-1 flex-col items-center justify-center gap-[29px] px-[24px] py-[64px]">
        <h1 className="text-center font-display text-[36px] leading-[1.2] tracking-[-1.6px] text-black sm:text-[53.5px]">
          <span className="block font-thin">GET SECOND OPINION</span>
          <span className="block font-medium">Experts Care</span>
        </h1>
        <p className="w-full max-w-[351px] text-center text-[15.65px] leading-[19px] text-[#868686]">
          get second opinion from international med specialists - manage your medical data
        </p>
        <Link
          href={user ? "/portal" : "/sign-up"}
          className="flex h-[53px] items-center justify-center rounded-[24px] bg-action px-[35px] text-[19.4px] leading-none text-[#f5f5f5] hover:bg-action-hover"
        >
          Get started
        </Link>
      </main>

      <footer className="bg-[#131415] px-[24px] py-[50px] text-white">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-[40px] md:flex-row md:justify-between md:px-[96px]">
          <div className="flex flex-col gap-[22px] pt-[12px]">
            <p className="text-[37.5px] leading-none font-bold">CrossDx</p>
            <p className="text-[15.65px]">Copyright © 2026 CrossDx</p>
          </div>
          <div className="flex gap-[20px] text-[15px] md:mr-[200px]">
            <ul className="flex w-[136px] flex-col gap-[19px] font-medium text-[#596271]">
              <li className="font-semibold text-link">Home</li>
              <li>For Patients</li>
              <li>For Doctors</li>
              <li>For Health Center/ Lab / Institutions</li>
            </ul>
            <ul className="flex w-[123px] flex-col gap-[19px] pt-[6px] font-medium text-[#596271]">
              <li className="font-semibold">About CrossDx</li>
              <li>For Patients</li>
              <li>For Doctors</li>
              <li>Contact</li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
