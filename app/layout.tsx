import PortalNavbar from "./components/portal/PortalNavbar";
import "./globals.css";

export default function HomeLayout({
  children, // will be a page or nested layout
}: {
  children: React.ReactNode;
}) {
  return (
    <html>
      <body suppressHydrationWarning>
        <PortalNavbar />
        {children}
      </body>
    </html>
  );
}
