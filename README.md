#projet folio 


#module pour l'auth : npm install @react-oauth/google

## Dépôts KPay

Le dépôt rapide utilise la passerelle hébergée KPay. Le navigateur n’envoie que le montant ; les identifiants `api_key` et `secret_key` restent dans l’environnement serveur.

Pour tester les fonctions localement, démarre Supabase puis lance :

```bash
supabase functions serve --env-file .env
```

Configure `api_key` et `secret_key` comme secrets du projet Supabase avec `supabase secrets set --env-file .env`. Utilise la clé API de test KPay ; la page hébergée KPay gère le parcours et les éventuels numéros de test. Folio ne demande ni ne stocke de numéro de paiement.

Applique la migration avant de déployer les fonctions :

```bash
supabase db push
supabase functions deploy kpay-init-deposit
supabase functions deploy kpay-verify-deposit
```