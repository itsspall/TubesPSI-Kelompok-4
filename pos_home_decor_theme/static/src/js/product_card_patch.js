/** @odoo-module **/

import { ProductCard } from "@point_of_sale/app/generic_components/product_card/product_card";
import { patch } from "@web/core/utils/patch";

patch(ProductCard.prototype, {
    // Fungsi untuk menambah/kurangi barang
    async updateQty(delta) {
        try {
            const pos = this.env.services.pos;
            const product = this.props.product;
            await pos.addLineToCurrentOrder({
                product_id: product,
                qty: delta,
            });
        } catch (e) {
            console.error("HomeDecor: Gagal update qty", e);
        }
    }
});
