"use client"

import { useEffect, useState } from "react"
import { Product } from "@vysesystem/types"
import { formatQuantity } from "@/_lib/schemas"
import { stockMovementTypes } from "@/_lib/constants"
import { formatDateTime } from "@/_lib/format"
import { useStockMovements } from "@/_hooks/use-products"
import Modal, { modalSecondaryButton } from "@/_components/Modals/Modal"
import PaginationBar from "@/_components/RegisterUi/PaginationBar"

const PAGE_SIZE = 10

interface Props {
    product: Product | null
    onClose: () => void
}

// Histórico de movimentações de estoque de um produto, da mais recente para a mais antiga
export default function ModalStockHistory({ product, onClose }: Props) {
    const [page, setPage] = useState(1)
    useEffect(() => setPage(1), [product])

    const { data, isLoading, isFetching, error } = useStockMovements(
        { productId: product?.id, page, pageSize: PAGE_SIZE },
        { enabled: product !== null },
    )
    const movements = data?.items ?? []

    return (
        <Modal open={product !== null} title="Histórico de Estoque" onClose={onClose} className="max-w-3xl">
            {product && <p className="text-[var(--sub-text)]">{product.code} · {product.name} · {formatQuantity(product.quantityInStock, product.unit)} em estoque</p>}
            <div className="overflow-x-auto">
                <table className="w-full text-[15px]">
                    <thead>
                        <tr className="text-left">
                            <th className="p-2">Data</th>
                            <th className="p-2">Tipo</th>
                            <th className="p-2 text-right">Qtd.</th>
                            <th className="p-2 text-right">Saldo</th>
                            <th className="p-2">Motivo</th>
                            <th className="p-2">Por</th>
                        </tr>
                    </thead>
                    <tbody>
                        {movements.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="text-center py-4 text-[var(--sub-text)]">
                                    {isLoading ? "Carregando histórico" : error ? `Não foi possível carregar: ${error.message}` : "Nenhuma movimentação registrada."}
                                </td>
                            </tr>
                        ) : movements.map(movement => (
                            <tr key={movement.id}>
                                <td className="p-2 border-t-2 border-[var(--foreground)] whitespace-nowrap">{formatDateTime(movement.createdAt)}</td>
                                <td className="p-2 border-t-2 border-[var(--foreground)]">{stockMovementTypes[movement.type]}</td>
                                <td className={`p-2 border-t-2 border-[var(--foreground)] text-right ${movement.quantity > 0 ? "text-green-500" : "text-red-400"}`}>
                                    {movement.quantity > 0 ? "+" : ""}{formatQuantity(movement.quantity)}
                                </td>
                                <td className="p-2 border-t-2 border-[var(--foreground)] text-right">{formatQuantity(movement.balanceAfter)}</td>
                                <td className="p-2 border-t-2 border-[var(--foreground)] text-[var(--sub-text)]">{movement.reason ?? "-"}</td>
                                <td className="p-2 border-t-2 border-[var(--foreground)] text-[var(--sub-text)]">{movement.userName ?? "-"}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <PaginationBar
                page={page}
                totalPages={data?.totalPages ?? 1}
                onPageChange={setPage}
                isFetching={isFetching && !isLoading}
                summary={<span className="text-[var(--sub-text)]">{data?.total ?? 0} movimentação(ões)</span>}
            />
            <div className="flex justify-end">
                <button type="button" onClick={onClose} className={modalSecondaryButton}>Fechar</button>
            </div>
        </Modal>
    )
}