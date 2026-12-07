/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // PDFの文字の取り出しはサーバーで、束ねずにそのまま使う
  serverExternalPackages: ["unpdf"],
};

export default nextConfig;
