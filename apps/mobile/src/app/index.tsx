import { Redirect } from "expo-router/build/link/Redirect"
import { useAuth } from "@/lib/auth"

export default function Index() {
    const { user } = useAuth()
    return <Redirect href={user ? "/dashboard" : "/login"} />
}