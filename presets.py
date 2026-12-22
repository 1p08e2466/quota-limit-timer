"""Contracts this plugin knows without configuration, written as ordinary ``contracts`` blocks.

A preset is listed on its own once one of its keys is set. ``preset: <name>`` in a user's block
starts from it, so a second account only needs its own ``id`` and ``key``.
"""

PRESETS = {
    'mistral': {
        'name': 'Mistral', 'source': 'http', 'provider': 'mistral',
        'key': ['MISTRAL_VIBE_API_KEY', 'MISTRAL_API_KEY'],
        'urls': {'budget': 'https://api.mistral.ai/v1/billing/budget',
                 'subscription': 'https://api.mistral.ai/v1/billing/subscription'},
        'plan': 'subscription.plan_name',
        'windows': [
            {'label': 'Vibe (monthly)', 'used': 'budget.vibe_budget.usage_percentage',
             'reset': 'budget.vibe_budget.reset_at', 'total': 'budget.vibe_budget.initial_budget',
             'unit': 'budget.vibe_budget.currency'},
            {'label': 'API (monthly)', 'used': 'budget.api_budget.usage_percentage',
             'reset': 'budget.api_budget.reset_at', 'total': 'budget.api_budget.initial_budget',
             'unit': 'budget.api_budget.currency'}],
        'notes': [{'text': 'Vibe (monthly): pay-as-you-go', 'when': 'budget.vibe_budget.payg_enabled'},
                  {'text': 'API (monthly): pay-as-you-go', 'when': 'budget.api_budget.payg_enabled'}],
    },
}
