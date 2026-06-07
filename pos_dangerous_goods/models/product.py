# -*- coding: utf-8 -*-
from odoo import fields, models, api

class ProductTemplate(models.Model):
    _inherit = 'product.template'

    is_dangerous_goods = fields.Boolean(
        string="Butuh Pengemasan Khusus", 
        default=False,
        help="Centang jika produk memerlukan penanganan atau pengemasan khusus kebersihan/keamanan."
    )
    packaging_warning_msg = fields.Text(
        string="Pesan Peringatan Pengemasan",
        default="⚠️ Barang Bahaya! Wajib dikemas secara khusus."
    )

    @api.model
    def _load_pos_data_fields(self, config):
        result = super()._load_pos_data_fields(config)
        result.extend(['is_dangerous_goods', 'packaging_warning_msg'])
        return result

class ProductProduct(models.Model):
    _inherit = 'product.product'

    @api.model
    def _load_pos_data_fields(self, config):
        result = super()._load_pos_data_fields(config)
        result.extend(['is_dangerous_goods', 'packaging_warning_msg'])
        return result
