import "./globals.css";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ConvexClientProvider } from "./ConvexClientProvider";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

// Layout didesain untuk lebar ±1920px. Di layar desktop yang lebih sempit
// (mis. laptop 14"), seluruh halaman di-zoom-out proporsional supaya tidak
// bertumpuk. Mobile/tablet (< 1024px) tidak diubah, tetap pakai layout responsif.
const APP_ZOOM_SCRIPT = `(function(){
  var BASE_WIDTH = 1920, MIN_ZOOM = 0.7, MIN_DESKTOP = 1024;
  var root = document.documentElement;
  function apply(){
    var w = window.innerWidth;
    var z = (w >= MIN_DESKTOP && w < BASE_WIDTH) ? Math.max(MIN_ZOOM, w / BASE_WIDTH) : 1;
    if (z < 1) {
      root.style.setProperty('--app-zoom', z.toFixed(4));
      root.setAttribute('data-app-zoom', '');
    } else {
      root.style.removeProperty('--app-zoom');
      root.removeAttribute('data-app-zoom');
    }
  }
  apply();
  window.addEventListener('resize', apply);
})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Skala seluruh aplikasi agar pas di laptop kecil (lihat globals.css: data-app-zoom) */}
        <script dangerouslySetInnerHTML={{ __html: APP_ZOOM_SCRIPT }} />
      </head>
      <body className={jakarta.variable}>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <ConvexClientProvider>
            <div className="app-zoom-root">{children}</div>
          </ConvexClientProvider>
        </ThemeProvider>
        <Toaster />
      </body>
    </html>
  );
}