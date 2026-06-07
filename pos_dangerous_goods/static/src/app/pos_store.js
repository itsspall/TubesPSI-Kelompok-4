import { PosStore } from "@point_of_sale/app/services/pos_store";
import { patch } from "@web/core/utils/patch";
import { AlertDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { _t } from "@web/core/l10n/translation";

patch(PosStore.prototype, {
    async addLineToCurrentOrder(vals, opts = {}, configure = true) {
        const line = await super.addLineToCurrentOrder(...arguments);
        if (line && line.product_id?.is_dangerous_goods) {
            await this.dialog.add(AlertDialog, {
                title: _t("Peringatan Pengemasan Khusus!"),
                body: line.product_id.packaging_warning_msg || _t("Produk ini memerlukan penanganan kemasan khusus keamanan!"),
            });
        }
        return line;
    }
});
