import logging
import midtransclient

from odoo import models

_logger = logging.getLogger(__name__)


class PaymentTransaction(models.Model):
    _inherit = 'payment.transaction'

    def _get_specific_rendering_values(self, processing_values):

        res = super()._get_specific_rendering_values(processing_values)

        if self.provider_code != 'midtrans':
            return res

        provider = self.provider_id

        snap = midtransclient.Snap(
            is_production=provider.midtrans_is_production,
            server_key=provider.midtrans_server_key,
            client_key=provider.midtrans_client_key
        )

        payload = {
            "transaction_details": {
                "order_id": self.reference,
                "gross_amount": int(self.amount),
            },
            "item_details": [{
                "id": self.reference,
                "price": int(self.amount),
                "quantity": 1,
                "name": f"Payment {self.reference}",
            }],
            "enabled_payments": [
                "qris",
                "gopay",
                "bank_transfer",
                "shopeepay",
                "credit_card",
                "kredivo",
            ]
        }

        transaction = snap.create_transaction(payload)

        _logger.info("MIDTRANS RESPONSE: %s", transaction)

        return {
            'api_url': transaction['redirect_url'],
        }

    def _process_notification_data(self, notification_data):

        super()._process_notification_data(notification_data)

        if self.provider_code != 'midtrans':
            return

        transaction_status = notification_data.get('transaction_status')

        if transaction_status in ['settlement', 'capture']:
            self._set_done()

        elif transaction_status == 'pending':
            self._set_pending()

        elif transaction_status in ['expire', 'cancel', 'deny']:
            self._set_canceled()