/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@lingualoop/types", "@lingualoop/ui", "@lingualoop/db", "@lingualoop/ai"],
  async redirects() {
    return [
      {
        source: "/workspaces",
        destination: "/choose-class",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
