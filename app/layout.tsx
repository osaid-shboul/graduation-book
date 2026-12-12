import type { Metadata } from "next";
export const metadata: Metadata = { title: "دفتر تخرّجي", description: "ذكريات وتواقيع يوم التخرّج" };
export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="ar" dir="rtl"><body>{children}</body></html>;
}
