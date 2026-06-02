/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { PaymentScreen } from "@point_of_sale/app/screens/payment_screen/payment_screen";

patch(PaymentScreen.prototype, {
    setup() {
        super.setup(...arguments);
        this.midtransPolling = null;
    },

    addNewPaymentLine(paymentMethod) {
        if (!paymentMethod.use_midtrans) {
            return super.addNewPaymentLine(...arguments);
        }
        // Intercept: don't add line yet, show QRIS first
        this._midtransPayment(paymentMethod);
        return true;
    },

    async _midtransPayment(paymentMethod) {
        const order = this.currentOrder;
        const amount = order.get_due();

        if (amount <= 0) {
            return;
        }

        const orderId = `POS-${order.uid}-${Date.now()}`;

        let result;
        try {
            result = await this.env.services.rpc('/pos/midtrans/create_qris', {
                order_id: orderId,
                amount: amount,
                payment_method_id: paymentMethod.id,
            });
        } catch (e) {
            console.error("Midtrans error:", e);
            alert("Gagal membuat QRIS: " + (e.message || e));
            return;
        }

        if (result && result.error) {
            alert("Midtrans Error: " + result.error);
            return;
        }

        if (result && result.qr_url) {
            this._showMidtransQR(result.qr_url, orderId, amount, paymentMethod, result.midtrans_qr_url);
        }
    },

    _showMidtransQR(qrUrl, orderId, amount, paymentMethod, midtransQrUrl) {
        const qrDiv = document.createElement('div');
        qrDiv.id = 'midtrans-qr-overlay';
        qrDiv.innerHTML = `
            <div style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:9999;display:flex;align-items:center;justify-content:center;">
                <div style="background:white;border-radius:16px;padding:32px;text-align:center;max-width:450px;">
                    <h2 style="margin-bottom:8px;">Scan QRIS</h2>
                    <p style="color:#666;margin-bottom:16px;">Total: Rp ${parseInt(amount).toLocaleString('id-ID')}</p>
                    <img src="${qrUrl}" style="width:280px;height:280px;margin-bottom:16px;" />
                    <p id="midtrans-status-text" style="color:#888;font-size:14px;">Menunggu pembayaran...</p>
                    <p style="font-size:11px;color:#aaa;margin-top:8px;word-break:break-all;">Simulator URL: <a href="${midtransQrUrl}" target="_blank" style="color:#007bff;">${midtransQrUrl}</a></p>
                    <button id="midtrans-cancel-btn" style="margin-top:16px;padding:10px 24px;background:#dc3545;color:white;border:none;border-radius:8px;cursor:pointer;font-size:16px;">Batal</button>
                </div>
            </div>
        `;
        document.body.appendChild(qrDiv);

        document.getElementById('midtrans-cancel-btn').addEventListener('click', () => {
            this._closeMidtransQR();
        });

        // Poll payment status
        this.midtransPolling = setInterval(async () => {
            try {
                const status = await this.env.services.rpc('/pos/midtrans/check_status', {
                    order_id: orderId,
                    payment_method_id: paymentMethod.id,
                });

                if (status && status.transaction_status === 'settlement') {
                    this._closeMidtransQR();
                    // Now add the payment line
                    this.currentOrder.add_paymentline(paymentMethod);
                    const line = this.currentOrder.get_paymentlines().slice(-1)[0];
                    if (line) {
                        line.set_amount(amount);
                    }
                    this.numberBuffer.reset();
                }
            } catch (e) {
                console.error("Polling error:", e);
            }
        }, 3000);
    },

    _closeMidtransQR() {
        if (this.midtransPolling) {
            clearInterval(this.midtransPolling);
            this.midtransPolling = null;
        }
        const overlay = document.getElementById('midtrans-qr-overlay');
        if (overlay) overlay.remove();
    },
});
