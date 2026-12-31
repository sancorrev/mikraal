import { api } from "../api";
import { apiOrders } from "./api-source";
import type { OrderDesk } from "./types";

export const orders: OrderDesk = apiOrders(api);
