export interface Product {
	id: string
	code: number
	// GTIN/EAN só com dígitos
	barcode?: string
	name: string
	finalPrice: number
	unitCost: number
	quantityInStock: number
	// 0 = sem alerta de estoque mínimo
	minStock: number
	weight: number
	ncm: string
	cfop: string
	icmsSituation: string
	icmsOrigin: number
	unit: string
	createdAt: Date
}