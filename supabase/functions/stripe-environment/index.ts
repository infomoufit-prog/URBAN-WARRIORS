import {stripeEnvironmentHandler} from '../_shared/stripe-environment-handler.ts';
Deno.serve((request:Request)=>stripeEnvironmentHandler(request));
