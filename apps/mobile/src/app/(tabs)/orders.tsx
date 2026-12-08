import { useEffect, useState } from "react"
import { FlatList, RefreshControl, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { useInfiniteQuery } from "@tanstack/react-query"
import type { SaleStatus } from "@vysesystem/types"
import { getSales } from "@vysesystem/api-client"
import { colors, spacing } from "@/lib/theme"
import { AppText, EmptyState, ErrorState, Field, Header, Loading, Segmented } from "@/components/ui"
import SaleRow from "@/components/SaleRow"

type StatusFilter = "ALL" | SaleStatus

const FILTERS: { label: string, value: StatusFilter }[] = [
    { label: "Todos", value: "ALL" },
    { label: "Concluídos", value: "COMPLETED" },
    { label: "Pendentes", value: "PENDING" },
    { label: "Cancelados", value: "CANCELLED" },
]

const PAGE_SIZE = 30

export default function OrdersScreen() {
    const [search, setSearch] = useState("")
    const [query, setQuery] = useState("")
    const [status, setStatus] = useState<StatusFilter>("ALL")

    // Espera o usuário parar de digitar antes de buscar
    useEffect(() => {
        const timer = setTimeout(() => setQuery(search.trim()), 400)
        return () => clearTimeout(timer)
    }, [search])

    const sales = useInfiniteQuery({
        queryKey: ["sales", "list", { q: query, status }],
        queryFn: ({ pageParam }) => getSales({
            page: pageParam,
            pageSize: PAGE_SIZE,
            q: query || undefined,
            status: status === "ALL" ? undefined : status,
        }),
        initialPageParam: 1,
        getNextPageParam: last => (last.page < last.totalPages ? last.page + 1 : undefined),
    })

    const items = sales.data?.pages.flatMap(page => page.items) ?? []
    const total = sales.data?.pages[0]?.total ?? 0

    return (
        <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.background }}>
            <FlatList
                data={items}
                keyExtractor={sale => sale.id}
                renderItem={({ item }) => <SaleRow sale={item} />}
                contentContainerStyle={{ padding: spacing.screen, paddingBottom: 32 }}
                keyboardShouldPersistTaps="handled"
                onEndReachedThreshold={0.4}
                onEndReached={() => {
                    if (sales.hasNextPage && !sales.isFetchingNextPage) sales.fetchNextPage()
                }}
                refreshControl={(
                    <RefreshControl
                        refreshing={sales.isRefetching && !sales.isFetchingNextPage}
                        onRefresh={() => sales.refetch()}
                        tintColor={colors.textHead}
                        colors={[colors.textHead]}
                    />
                )}
                ListHeaderComponent={(
                    <View style={{ gap: spacing.gap, paddingBottom: 8 }}>
                        <Header title="Pedidos" subtitle="Todas as vendas da empresa." />
                        <Field
                            label="Buscar"
                            placeholder="Número, cliente ou vendedor"
                            value={search}
                            onChangeText={setSearch}
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="search"
                        />
                        <Segmented options={FILTERS} value={status} onChange={setStatus} />
                        {sales.data && (
                            <AppText variant="caption" muted aria-live="polite">
                                {total} pedido(s)
                            </AppText>
                        )}
                    </View>
                )}
                ListEmptyComponent={
                    sales.isLoading ? <Loading /> : sales.error ? (
                        <ErrorState message={sales.error.message} onRetry={() => sales.refetch()} />
                    ) : (
                        <EmptyState message={query || status !== "ALL" ? "Nenhum pedido encontrado com esses filtros." : "Nenhum pedido ainda. As vendas feitas no PDV aparecem aqui."} />
                    )
                }
                ListFooterComponent={sales.isFetchingNextPage ? <Loading label="Carregando mais" /> : null}
            />
        </SafeAreaView>
    )
}