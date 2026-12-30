// Server-side opt-ins. Existing provider credentials alone never enable delivery.
export function deliveryEnabled(env=process.env){
  return env.WHATSAPP_DELIVERY_ENABLED==="true" && env.DISPATCH_PAUSED!=="true";
}

export function assertDeliveryEnabled(){
  if(!deliveryEnabled()) throw Object.assign(new Error("WhatsApp delivery is disabled"),{status:403});
}
