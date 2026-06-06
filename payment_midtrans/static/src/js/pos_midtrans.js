/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { PaymentScreen } from "@point_of_sale/app/screens/payment_screen/payment_screen";

const MIDTRANS_PAYMENT_TYPES = [
    { value: 'qris', label: 'QRIS', sub: 'OVO, Dana, LinkAja, etc', icon: '/payment_midtrans/static/src/img/qris.png' },
    { value: 'gopay', label: 'GoPay', sub: 'Bayar pakai aplikasi Gojek', icon: '/payment_midtrans/static/src/img/gopay.png' },
    { value: 'bank_transfer', label: 'Bank Transfer / VA', sub: 'BCA, Mandiri, BNI, BRI', icon: '/payment_midtrans/static/src/img/bank-transfer.png' },
    { value: 'shopeepay', label: 'ShopeePay', sub: 'Bayar pakai aplikasi Shopee', icon: '/payment_midtrans/static/src/img/shopeepay.png' },
    { value: 'credit_card', label: 'Credit Card', sub: 'Visa, Mastercard, JCB', icon: '/payment_midtrans/static/src/img/credit-card.png' },
    { value: 'kredivo', label: 'Kredivo', sub: 'Beli sekarang, bayar nanti', icon: '/payment_midtrans/static/src/img/kredivo.png' },
];

patch(PaymentScreen.prototype, {
    setup() {
        super.setup(...arguments);
        this.midtransPolling = null;
        this.midtransPopup = null;
        this._injectMidtransStyles();
    },

    _injectMidtransStyles() {
        if (document.getElementById('midtrans-styles')) return;
        const style = document.createElement('style');
        style.id = 'midtrans-styles';
        style.innerHTML = `
            .midtrans-overlay {
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                background: rgba(0,0,0,0.5); z-index: 9999;
                display: flex; align-items: center; justify-content: center;
                backdrop-filter: blur(4px);
            }
            .midtrans-modal {
                background: #f8f9fa; border-radius: 20px; width: 100%; max-width: 400px;
                box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04);
                overflow: hidden; animation: midtrans-fade-up 0.3s ease-out;
            }
            @keyframes midtrans-fade-up {
                from { opacity: 0; transform: translateY(20px); }
                to { opacity: 1; transform: translateY(0); }
            }
            .midtrans-header {
                padding: 20px; background: white; border-bottom: 1px solid #eee;
                display: flex; align-items: center; justify-content: space-between;
            }
            .midtrans-header h2 { margin: 0; font-size: 1.25rem; font-weight: 700; color: #1a1a1a; }
            .midtrans-close { cursor: pointer; font-size: 20px; color: #666; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: 50%; transition: background 0.2s; }
            .midtrans-close:hover { background: #f0f0f0; }
            .midtrans-list { padding: 16px; max-height: 60vh; overflow-y: auto; }
            .midtrans-item {
                background: white; border: 1px solid #eee; border-radius: 12px;
                padding: 16px; margin-bottom: 12px; cursor: pointer;
                display: flex; align-items: center; gap: 16px;
                transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
            }
            .midtrans-item:hover { border-color: #ff9800; transform: scale(1.02); box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
            .midtrans-item-icon { width: 48px; height: 48px; background: white; border-radius: 10px; display: flex; align-items: center; justify-content: center; overflow: hidden; border: 1px solid #f0f0f0; }
            .midtrans-item-icon img { width: 100%; height: 100%; object-fit: contain; padding: 4px; }
            .midtrans-item-info { flex: 1; text-align: left; }
            .midtrans-item-label { display: block; font-weight: 600; font-size: 15px; color: #1a1a1a; }
            .midtrans-item-sub { display: block; font-size: 12px; color: #888; margin-top: 2px; }
            .midtrans-item-arrow { color: #ccc; font-size: 18px; }
            .midtrans-footer { padding: 16px; background: white; border-top: 1px solid #eee; }
            .midtrans-btn-cancel { width: 100%; padding: 12px; border: none; border-radius: 12px; background: #6c757d; color: white; font-weight: 600; cursor: pointer; transition: opacity 0.2s; }
            .midtrans-btn-cancel:hover { opacity: 0.9; }
        `;
        document.head.appendChild(style);
    },

    addNewPaymentLine(paymentMethod) {
        if (!paymentMethod.use_midtrans) {
            return super.addNewPaymentLine(...arguments);
        }
        this._showMidtransTypeSelector(paymentMethod);
        return true;
    },

    addPaymentLine(paymentMethod) {
        if (paymentMethod.use_midtrans) {
            this._showMidtransTypeSelector(paymentMethod);
            return true;
        }
        return super.addPaymentLine(...arguments);
    },

    _showMidtransTypeSelector(paymentMethod) {
        const overlay = document.createElement('div');
        overlay.className = 'midtrans-overlay';
        overlay.id = 'midtrans-type-selector';
        overlay.innerHTML = `
            <div class="midtrans-modal">
                <div class="midtrans-header">
                    <span class="midtrans-close" id="midtrans-close-btn">&times;</span>
                    <h2>Pilih Metode</h2>
                    <span style="color: #ff9800; font-weight: 600; font-size: 14px;">Midtrans</span>
                </div>
                <div class="midtrans-list">
                    ${MIDTRANS_PAYMENT_TYPES.map(t => `
                        <div class="midtrans-item" data-type="${t.value}">
                            <div class="midtrans-item-icon">
                                <img src="${t.icon}" alt="${t.label}"/>
                            </div>
                            <div class="midtrans-item-info">
                                <span class="midtrans-item-label">${t.label}</span>
                                <span class="midtrans-item-sub">${t.sub}</span>
                            </div>
                            <div class="midtrans-item-arrow">&rsaquo;</div>
                        </div>
                    `).join('')}
                </div>
                <div class="midtrans-footer">
                    <button class="midtrans-btn-cancel" id="midtrans-type-cancel">Batal</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        overlay.querySelectorAll('.midtrans-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const paymentType = btn.dataset.type;
                overlay.remove();
                this._midtransPayment(paymentMethod, paymentType);
            });
        });

        const closeBtn = () => overlay.remove();
        document.getElementById('midtrans-type-cancel').addEventListener('click', closeBtn);
        document.getElementById('midtrans-close-btn').addEventListener('click', closeBtn);
    },

    async _callMidtransRpc(route, params) {
        // Find RPC service dynamically in Odoo 18 POS
        const rpcService = this.env.services.rpc || this.env.services.jsonrpc;
        if (typeof rpcService === 'function') {
            return await rpcService(route, params);
        }
        
        // Fallback for Odoo 18 if service is inside an object
        if (rpcService && typeof rpcService.query === 'function') {
            return await rpcService.query({ route, params });
        }

        // Final fallback: use native fetch with Odoo session context
        const response = await fetch(route, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: "2.0", method: "call", params })
        });
        const result = await response.json();
        return result.result;
    },

    async _midtransPayment(paymentMethod, paymentType) {
        const order = this.currentOrder;
        const amount = order.get_due();

        if (amount <= 0) return;

        const orderId = `POS-${order.uid}-${Date.now()}`;

        let result;
        try {
            result = await this._callMidtransRpc('/pos/midtrans/create_transaction', {
                order_id: orderId,
                amount: amount,
                payment_method_id: paymentMethod.id,
                payment_type: paymentType,
            });
        } catch (e) {
            console.error("Midtrans error:", e);
            alert("Gagal membuat transaksi: " + (e.message || e));
            return;
        }

        if (result && result.error) {
            alert("Midtrans Error: " + result.error);
            return;
        }

        if (result && result.redirect_url) {
            this._showMidtransSnap(result.redirect_url, orderId, amount, paymentMethod);
        }
    },

    _showMidtransSnap(redirectUrl, orderId, amount, paymentMethod) {
        const popupWidth = 600;
        const popupHeight = 700;
        const left = (screen.width - popupWidth) / 2;
        const top = (screen.height - popupHeight) / 2;

        this.midtransPopup = window.open(
            redirectUrl,
            'MidtransPayment',
            `width=${popupWidth},height=${popupHeight},left=${left},top=${top},scrollbars=yes,resizable=yes`
        );

        const overlay = document.createElement('div');
        overlay.className = 'midtrans-overlay';
        overlay.id = 'midtrans-overlay';
        overlay.innerHTML = `
            <div class="midtrans-modal" style="text-align: center; padding: 32px;">
                <div style="font-size: 64px; margin-bottom: 16px;">⏳</div>
                <h2 style="margin-bottom: 8px;">Menunggu Pembayaran</h2>
                <p style="color: #666; margin-bottom: 24px;">Total Tagihan: <br><b style="font-size: 24px; color: #1a1a1a;">Rp ${parseInt(amount).toLocaleString('id-ID')}</b></p>
                <div style="background: #fff8f0; border: 1px solid #ffe0b2; padding: 16px; border-radius: 12px; margin-bottom: 24px;">
                    <p style="margin: 0; font-size: 14px; color: #e65100;">Selesaikan pembayaran pada jendela yang terbuka.</p>
                </div>
                <button class="midtrans-btn-cancel" id="midtrans-cancel-btn" style="background: #ff5252;">Batalkan Transaksi</button>
            </div>
        `;
        document.body.appendChild(overlay);

        document.getElementById('midtrans-cancel-btn').addEventListener('click', () => {
            this._closeMidtrans();
        });

        this.midtransPolling = setInterval(async () => {
            try {
                if (this.midtransPopup && this.midtransPopup.closed) {
                    this._closeMidtrans();
                    return;
                }

                const status = await this._callMidtransRpc('/pos/midtrans/check_status', {
                    order_id: orderId,
                    payment_method_id: paymentMethod.id,
                });
                if (status && (status.transaction_status === 'settlement' || status.transaction_status === 'capture')) {
                    this._closeMidtrans();

                    // Add the payment line
                    this.currentOrder.add_paymentline(paymentMethod);
                    const line = this.currentOrder.get_paymentlines().slice(-1)[0];
                    if (line) {
                        line.set_amount(amount);
                    }
                    this.numberBuffer.reset();
                } else if (status && ['expire', 'cancel', 'deny'].includes(status.transaction_status)) {

                    alert("Pembayaran dibatalkan atau kedaluwarsa.");
                }
            } catch (e) {
                console.error("Polling error:", e);
            }
        }, 3000);
    },

    _closeMidtrans() {
        if (this.midtransPolling) {
            clearInterval(this.midtransPolling);
            this.midtransPolling = null;
        }
        if (this.midtransPopup && !this.midtransPopup.closed) {
            this.midtransPopup.close();
        }
        this.midtransPopup = null;
        const overlay = document.getElementById('midtrans-overlay');
        if (overlay) overlay.remove();
    },
});
