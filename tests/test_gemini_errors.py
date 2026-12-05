import asyncio
import json
import unittest
from unittest.mock import patch

import httpx
from fastapi import HTTPException

from server import gemini_errors
from server.app import model_json

# What Google sent on 2026-12-05 when the owner's prepaid credits ran out (the wizard showed "incomplete or unreadable").
DEPLETED = {'error': {'code': 402, 'message': 'Your prepayment credits are depleted. Please go to AI Studio at https://ai.studio/projects to manage your project and billing.', 'status': 'PAYMENT_REQUIRED'}}


def ask(handler):
    real = httpx.AsyncClient
    with patch('server.app.httpx.AsyncClient', lambda **kw: real(transport=httpx.MockTransport(handler), **kw)):
        return asyncio.run(model_json('prompt', ('key', 'gemini-pro-latest')))


class GeminiErrorTests(unittest.TestCase):
    def test_used_up_credits_say_so_and_point_to_billing(self):
        with self.assertRaises(HTTPException) as caught:
            ask(lambda r: httpx.Response(402, json=DEPLETED))
        self.assertEqual(caught.exception.status_code, 402)
        self.assertIn('prepaid credits have run out', caught.exception.detail)
        self.assertIn('Billing', caught.exception.detail)
        self.assertNotIn('unreadable', caught.exception.detail)

    def test_each_kind_of_refusal_has_its_own_message(self):
        cases = {429: 'quota', 403: 'API key', 404: '“gemini-x”', 400: 'refused', 503: 'overloaded', 418: 'HTTP 418'}
        for status, words in cases.items():
            code, message = gemini_errors.explain(status, json.dumps({'error': {'message': 'Google detail'}}), 'gemini-x')
            self.assertIn(words, message, status)
            self.assertIn('Google detail', message, status)
        self.assertEqual(gemini_errors.explain(200, b'not json')[0], 502)
        self.assertEqual(gemini_errors.google_message([{'error': {'message': ' a  b '}}]), 'a b')

    def test_a_cut_off_or_blocked_answer_says_why(self):
        def cut(_):
            return httpx.Response(200, json={'candidates': [{'finishReason': 'MAX_TOKENS', 'content': {'parts': [{'text': '{"text":"x'}]}}]})
        with self.assertRaises(HTTPException) as caught:
            ask(cut)
        self.assertIn('too long', caught.exception.detail)
        with self.assertRaises(HTTPException) as caught:
            ask(lambda _: httpx.Response(200, json={'promptFeedback': {'blockReason': 'SAFETY'}}))
        self.assertIn('blocked: SAFETY', caught.exception.detail)

    def test_a_good_answer_still_comes_through(self):
        ok = {'candidates': [{'finishReason': 'STOP', 'content': {'parts': [{'text': '{"text":"overview"}'}]}}]}
        self.assertEqual(ask(lambda _: httpx.Response(200, json=ok)), {'text': 'overview'})

    def test_a_timeout_is_not_called_unreadable(self):
        def slow(_):
            raise httpx.ReadTimeout('slow')
        with self.assertRaises(HTTPException) as caught:
            ask(slow)
        self.assertEqual(caught.exception.status_code, 504)


if __name__ == '__main__':
    unittest.main()
