/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@lingualoop/types", "@lingualoop/ui", "@lingualoop/db", "@lingualoop/ai"],
};

export default nextConfig;
