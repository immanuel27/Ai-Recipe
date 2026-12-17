"use client"

import * as React from "react"
import { Controller, useFormContext, useWatch } from "react-hook-form"

import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { InsetPanel } from "@/components/shared/inset-panel"
import { useAppStore } from "@/components/providers/app-store"
import type { ListingFormValues } from "@/components/sell/listing-schema"
import { PLATFORM_FEE, formatPrice, sellerEarnings } from "@/lib/format"
import { useSellerStatus } from "@/hooks/use-seller-status"
import { supabaseConfigured } from "@/lib/supabase/env"

/**
 * The price, with live earnings. Lives on the Details step. With real payments (Bachs direct
 * charges) anyone can set a price; a creator who isn't verified yet gets a "Verify to sell" step
 * after the recipe (create-listing-form). Bundles are demo-only (checkout sells one recipe at a time).
 */
export function PricingFields() {
  return supabaseConfigured ? <PaidPricingFields /> : <DemoPricingFields />
}

function PaidPricingFields() {
  const { control, register, formState } = useFormContext<ListingFormValues>()
  const price = useWatch({ control, name: "price" })
  const { state } = useSellerStatus()
  const cents = Number.isFinite(price) ? Math.round(price * 100) : 0
  const { errors } = formState
  const verified = state !== "loading" && state.status === "ready"

  return (
    <Field data-invalid={!!errors.price}>
      <FieldLabel htmlFor="price">Price (USD)</FieldLabel>
      <div className="relative sm:max-w-xs">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">$</span>
        <Input
          id="price"
          type="number"
          inputMode="decimal"
          min={0}
          max={500}
          step={0.5}
          className="h-11 pl-7 font-semibold tabular-nums"
          aria-invalid={!!errors.price}
          aria-describedby="price-earnings"
          {...register("price", { valueAsNumber: true })}
        />
      </div>
      <FieldError errors={[errors.price]} />
      <FieldDescription id="price-earnings" aria-live="polite">
        {cents === 0
          ? "0 = free: anyone can unlock it."
          : `You earn up to ${formatPrice(sellerEarnings(cents), { free: false })} after the ${PLATFORM_FEE * 100}% Ai Recipy fee (Bachs's payment fee comes out of the sale).${
              verified ? "" : " You'll verify your ID with Bachs before it goes on sale."
            }`}
      </FieldDescription>
    </Field>
  )
}

function DemoPricingFields() {
  const { control, register, setValue, formState } = useFormContext<ListingFormValues>()
  const [mode, price, bundleSlugs] = useWatch({
    control,
    name: ["pricingMode", "price", "bundleSlugs"],
  })
  const { createdListings } = useAppStore()
  const cents = Number.isFinite(price) ? Math.round(price * 100) : 0
  const { errors } = formState

  return (
    <>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Controller
          control={control}
          name="pricingMode"
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor="pricingMode">Sell as</FieldLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="pricingMode" className="h-11! w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Single recipe</SelectItem>
                  <SelectItem value="bundle">Bundle</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
        />
        <Field data-invalid={!!errors.price}>
          <FieldLabel htmlFor="price">{mode === "bundle" ? "Bundle price" : "Price"}</FieldLabel>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">
              $
            </span>
            <Input
              id="price"
              type="number"
              inputMode="decimal"
              min={0}
              max={500}
              step={0.5}
              className="h-11 pl-7 font-semibold tabular-nums"
              aria-invalid={!!errors.price}
              aria-describedby="price-earnings"
              {...register("price", { valueAsNumber: true })}
            />
          </div>
          <FieldError errors={[errors.price]} />
        </Field>
      </div>
      <FieldDescription id="price-earnings" aria-live="polite" className="-mt-2">
        {cents === 0
          ? "Free: buyers unlock it instantly."
          : `You earn ${formatPrice(sellerEarnings(cents), { free: false })} after the ${PLATFORM_FEE * 100}% fee`}
      </FieldDescription>

      {mode === "bundle" && (
        <Field data-invalid={!!errors.bundleSlugs}>
          <FieldLabel>Include in bundle</FieldLabel>
          {createdListings.length === 0 ? (
            <InsetPanel className="text-sm text-muted-foreground">
              Bundles combine this recipe with ones you&apos;ve already published. Publish one recipe first, then come
              back to bundle.
            </InsetPanel>
          ) : (
            <InsetPanel className="flex flex-col divide-y divide-border p-0">
              {createdListings.map((l) => {
                const id = `bundle-${l.slug}`
                return (
                  <div key={l.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <label htmlFor={id} className="min-w-0 flex-1 truncate text-sm font-medium">
                      {l.title}
                    </label>
                    <Switch
                      id={id}
                      checked={bundleSlugs.includes(l.slug)}
                      onCheckedChange={(on) =>
                        setValue(
                          "bundleSlugs",
                          on ? [...bundleSlugs, l.slug] : bundleSlugs.filter((s) => s !== l.slug),
                          { shouldValidate: true }
                        )
                      }
                    />
                  </div>
                )
              })}
            </InsetPanel>
          )}
          <FieldError errors={[errors.bundleSlugs]} />
        </Field>
      )}
    </>
  )
}
