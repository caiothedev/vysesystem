import type { NextConfig } from "next"
import { loadRootEnv } from "./load-env"

loadRootEnv()

const nextConfig: NextConfig = {
    transpilePackages: ["@vysesystem/types", "@vysesystem/schemas", "@vysesystem/api-client"],
}

export default nextConfig
