from odoo import models, fields


class PaymentProvider(models.Model):
    _inherit = 'payment.provider'

    code = fields.Selection(
        selection_add=[('midtrans', "Midtrans")],
        ondelete={'midtrans': 'set default'}
    )

    midtrans_server_key = fields.Char(
        string="Midtrans Server Key",
        required_if_provider='midtrans',
    )

    midtrans_client_key = fields.Char(
        string="Midtrans Client Key",
        required_if_provider='midtrans',
    )

    midtrans_is_production = fields.Boolean(
        string="Production Environment",
        default=False
    )

    def _get_default_payment_method_codes(self):
        default_codes = super()._get_default_payment_method_codes()
        if self.code != 'midtrans':
            return default_codes
        return default_codes + ['card']