import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/context/AppContext";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "Parkalogic Reporting Platform",
  description: "Financial, operational, occupancy, transient, and hotel-invoice reporting for parking garages.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full flex bg-zinc-100 text-zinc-900 antialiased">
        <AppProvider>
          <Nav />
          <main className="flex-1 min-w-0 overflow-y-auto h-screen">
            <div className="max-w-[1400px] mx-auto p-6">{children}</div>
          </main>
        </AppProvider>
      </body>
    </html>
  );
}
