function yearly(credits,price_inr,students,batches) {
  return Object.freeze({credits,price_inr,price_paise:price_inr*100,billing_period:"year",students,batches});
}
const starter = yearly(12000,14999,100,5);
const growth = yearly(36000,34999,350,20);
const pro = yearly(100000,69999,1000,null);
export const planDefaults = Object.freeze({starter,growth,pro,enterprise:pro,custom:starter});
