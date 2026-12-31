import { body, type KraalApi } from "../api/client";
import type { OrderDesk } from "./types";

const of = (id: string) => ({ path: { id } });

export function apiOrders(api: KraalApi): OrderDesk {
  return {
    list: async (signal) => (await body(api.GET("/v1/kraal/order-forms", { signal }))).forms,
    one: (id, signal) => body(api.GET("/v1/kraal/order-forms/{id}", { params: of(id), signal })),
    orders: async (id, signal) => (await body(api.GET("/v1/kraal/order-forms/{id}/orders", { params: of(id), signal }))).orders,
    create: async (form) => (await body(api.POST("/v1/kraal/order-forms", { body: form }))).form,
    change: async (id, form) => (await body(api.PUT("/v1/kraal/order-forms/{id}", { params: of(id), body: form }))).form,
    close: async (id, cancel) => void (await body(api.POST("/v1/kraal/order-forms/{id}/close", { params: of(id), body: { cancel } }))),
    deliver: async (id, orderIds, delivered) => void (await body(api.POST("/v1/kraal/order-forms/{id}/deliveries", { params: of(id), body: { orderIds: [...orderIds], delivered } }))),
    cancel: async (id) => void (await body(api.POST("/v1/kraal/orders/{id}/cancel", { params: of(id) }))),
  };
}
