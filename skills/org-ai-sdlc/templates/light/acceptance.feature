# One scenario per requirement, with real values, each with its own @AC-n and the @Rn it proves. Example:
#
# Feature: Saved items
#
#   @R1 @AC-1 @api
#   Scenario: A saved item leaves the cart
#     Given a cart with 2 mugs
#     When the shopper saves the mugs
#     Then the cart is empty and the saved list holds 2 mugs
