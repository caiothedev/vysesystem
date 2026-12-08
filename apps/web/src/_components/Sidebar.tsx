import { cn } from "@/_lib/utils"
import Header from "./SidebarUi/Header"
import Nav from "./SidebarUi/Nav"
import Footer from "./SidebarUi/Footer"

interface SidebarProps {
    open: boolean
    onClose: () => void
}

export function Sidebar({ open, onClose }: SidebarProps) {
    return (
        <>
            <div
                onClick={onClose}
                aria-hidden="true"
                className={cn(
                    "fixed inset-0 z-[199] nav-mobile-overlay transition-normal lg:hidden",
                    open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
                )}
            />
            <aside
                id="dashboard-sidebar"
                aria-label="Menu do painel"
                className={cn(
                    "fixed top-0 bottom-0 z-[200] w-[350px] max-w-[85vw] flex flex-col justify-between gap-[30px] p-[10px] overflow-y-auto",
                    "bg-[var(--drawer-background)] rounded-r-[30px] transition-normal",
                    open ? "left-0 visible" : "-left-[360px] invisible",
                    "lg:static lg:visible lg:h-full lg:min-w-[350px] lg:max-w-[350px] lg:bg-transparent lg:rounded-none lg:transition-none",
                )}
            >
                <div className="w-full flex flex-col gap-[10px]">
                    <Header />
                    <Nav />
                </div>
                <Footer />
            </aside>
        </>
    )
}