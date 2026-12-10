"use client"

import { usePathname } from "next/navigation"
import { type Icon } from "@tabler/icons-react"
import Link from "next/link"
import { useState } from "react"
import { IconChevronRight } from "@tabler/icons-react"

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"

export interface NavItem {
  title: string
  url?: string
  icon?: Icon
  roles?: string[]
  items?: NavItem[]
}

const baseButton =
  "h-9 rounded-lg text-[13px] tracking-wide transition-all duration-150 [&_svg]:h-[18px] [&_svg]:w-[18px] [&_svg]:transition-colors"
const idleButton =
  "text-purple-100/75 font-medium hover:text-white hover:bg-white/[0.06] [&_svg]:text-purple-300/60 hover:[&_svg]:text-purple-200"
const activeButton =
  "bg-gradient-to-r from-violet-500/30 via-purple-500/15 to-transparent text-white font-semibold ring-1 ring-inset ring-purple-400/20 shadow-[0_0_18px_-6px_rgba(167,139,250,0.55)] [&_svg]:text-violet-300 hover:bg-violet-500/25"

export function NavMain({ items, label }: { items: NavItem[]; label?: string }) {
  const pathname = usePathname()

  const isActive = (url?: string) => {
    if (!url) return false
    return pathname === url || pathname?.startsWith(url + "/")
  }

  // Submenu yang berisi halaman aktif otomatis terbuka
  const [openMenus, setOpenMenus] = useState<Set<string>>(
    () => new Set(items.filter((i) => i.items?.some((s) => isActive(s.url))).map((i) => i.title)),
  )

  const toggleMenu = (title: string) => {
    setOpenMenus((prev) => {
      const next = new Set(prev)
      next.has(title) ? next.delete(title) : next.add(title)
      return next
    })
  }

  return (
    <SidebarGroup className="py-1">
      {label && (
        <SidebarGroupLabel className="h-7 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-purple-300/45">
          {label}
        </SidebarGroupLabel>
      )}
      <SidebarGroupContent>
        <SidebarMenu className="gap-y-0.5">
          {items.map((item) => {
            const hasSubmenu = item.items && item.items.length > 0
            const childActive = hasSubmenu && item.items!.some((s) => isActive(s.url))
            const active = isActive(item.url)
            const isOpen = openMenus.has(item.title)

            return (
              <SidebarMenuItem key={item.title} className="relative">
                {hasSubmenu ? (
                  <>
                    <SidebarMenuButton
                      onClick={() => toggleMenu(item.title)}
                      tooltip={item.title}
                      className={`cursor-pointer ${baseButton} ${
                        childActive ? "text-white font-semibold [&_svg]:text-violet-300" : idleButton
                      }`}
                    >
                      {item.icon && <item.icon />}
                      <span>{item.title}</span>
                      <IconChevronRight
                        className={`ml-auto !h-3.5 !w-3.5 !text-purple-300/40 transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}
                      />
                    </SidebarMenuButton>
                    {isOpen && (
                      <SidebarMenuSub className="ml-[17px] mt-0.5 gap-y-0.5 border-l border-purple-500/20 pl-2 pr-0">
                        {item.items!.map((subItem) => {
                          const subActive = isActive(subItem.url)
                          return (
                            <SidebarMenuSubItem key={subItem.title}>
                              <SidebarMenuSubButton
                                asChild
                                className={`h-8 rounded-md text-[12.5px] tracking-wide transition-all duration-150 [&_svg]:h-4 [&_svg]:w-4 ${
                                  subActive
                                    ? "bg-violet-500/20 text-white font-semibold [&_svg]:text-violet-300"
                                    : "text-purple-100/70 font-medium hover:text-white hover:bg-white/[0.06] [&_svg]:text-purple-300/55"
                                }`}
                              >
                                <Link href={subItem.url || "#"}>
                                  {subItem.icon && <subItem.icon />}
                                  <span>{subItem.title}</span>
                                </Link>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          )
                        })}
                      </SidebarMenuSub>
                    )}
                  </>
                ) : (
                  <>
                    {active && (
                      <span className="absolute -left-2 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-violet-300 to-purple-500 shadow-[0_0_8px_rgba(167,139,250,0.8)] group-data-[collapsible=icon]:hidden" />
                    )}
                    <SidebarMenuButton
                      asChild
                      tooltip={item.title}
                      className={`${baseButton} ${active ? activeButton : idleButton}`}
                    >
                      <Link href={item.url || "#"}>
                        {item.icon && <item.icon />}
                        <span className="truncate">{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </>
                )}
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
