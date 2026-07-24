import { useState } from 'react';
import { api } from './integrations/aws-blocks/client';

export default function App() {
  const [greeting, setGreeting] = useState<string | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);

  async function handleGreet() {
    try {
      const data = await api.helloWorld();
      setGreeting(data?.message ?? 'No message');
    } catch (err: any) {
      setGreeting(`Error: ${err.message}`);
    }
  }

  async function handlePayment() {
    try {
      const data = await api.processPayment({ amount: 1000, currency: 'usd' });
      setPaymentStatus(data?.status ?? 'unknown');
    } catch (err: any) {
      setPaymentStatus(`Error: ${err.message}`);
    }
  }

  return (
    <div>
      <h1>Synthetic Supabase App</h1>

      <section>
        <h2>Greeting</h2>
        <button onClick={handleGreet}>Say Hello</button>
        {greeting && <p>{greeting}</p>}
      </section>

      <section>
        <h2>Payment</h2>
        <button onClick={handlePayment}>Process Payment</button>
        {paymentStatus && <p>Status: {paymentStatus}</p>}
      </section>
    </div>
  );
}
