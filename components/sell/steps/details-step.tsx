"use client"

import { Controller, useFormContext, useWatch } from "react-hook-form"

import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { ListingFormValues } from "@/components/sell/listing-schema"
import { TagInput } from "@/components/sell/tag-input"
import { CoverField } from "@/components/sell/steps/cover-field"
import { ProofShotsField } from "@/components/sell/steps/proof-shots-field"
import { PricingFields } from "@/components/sell/steps/pricing-step"
import { ToolLogo } from "@/components/shared/tool-logo"
import { toolsForPostType } from "@/lib/mock/tools"
import { cn } from "@/lib/utils"
import { PAYMENTS_ENABLED } from "@/lib/flags"

/**
 * Step 2, kept as simple as posting on social media (founder's call, 2026-12-23): the cover,
 * a title with an optional caption in one box, tool chips, tags and an optional proof link.
 */
export function DetailsStep({ footer }: { footer: React.ReactNode }) {
  const { register, control, formState } = useFormContext<ListingFormValues>()
  const { errors } = formState
  const [postType, proofShots] = useWatch({ control, name: ["postType", "proofShots"] })
  const options = toolsForPostType(postType)
  const proofError = !!errors.proofUrl || !!errors.proofShots
  // Screenshots are for motion graphics (rendered from code, so no share link or AI tag).
  // Older posts that already have some keep seeing them.
  const showShots = postType === "motion" || proofShots.length > 0

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-12">
        <div className="md:sticky md:top-6 md:self-start">
          <CoverField />
        </div>

        <div className="flex flex-col gap-5 md:pt-11">
          <FieldGroup className="gap-4">
            {/* Like a social post: a title and an optional caption in one box */}
            <div
              className={cn(
                "flex flex-col rounded-2xl bg-card ring-1 ring-foreground/10 focus-within:ring-2 focus-within:ring-ring",
                (errors.title || errors.description) && "ring-destructive/60"
              )}
            >
              <label htmlFor="title" className="sr-only">
                Title
              </label>
              <input
                id="title"
                className="h-14 rounded-t-2xl bg-transparent px-4 text-lg font-semibold outline-none placeholder:text-muted-foreground"
                placeholder="Add a title"
                autoComplete="off"
                aria-invalid={!!errors.title}
                {...register("title")}
              />
              <label htmlFor="description" className="sr-only">
                Caption (optional)
              </label>
              <textarea
                id="description"
                rows={2}
                className="field-sizing-content min-h-16 resize-none rounded-b-2xl bg-transparent px-4 pb-4 text-sm outline-none placeholder:text-muted-foreground"
                placeholder="Say something about it (optional)"
                aria-invalid={!!errors.description}
                {...register("description")}
              />
            </div>
            {(errors.title || errors.description) && (
              <FieldError errors={[errors.title, errors.description].filter((e) => e !== undefined)} />
            )}

            <Controller
              control={control}
              name="tools"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel id="tools-label">Tools</FieldLabel>
                  <div role="group" aria-labelledby="tools-label" className="flex flex-wrap gap-2">
                    {options.map((t) => {
                      const on = field.value.includes(t.id)
                      return (
                        <button
                          key={t.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            field.onChange(on ? field.value.filter((id) => id !== t.id) : [...field.value, t.id])
                          }
                          className={cn(
                            "inline-flex h-10 items-center gap-2 rounded-full pr-4 pl-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                            on
                              ? "bg-primary text-primary-foreground"
                              : "bg-card text-foreground ring-1 ring-foreground/10 hover:bg-muted"
                          )}
                        >
                          <ToolLogo tool={t.id} className="size-6" />
                          {t.name}
                        </button>
                      )
                    })}
                  </div>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={control}
              name="tags"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="tags">Tags</FieldLabel>
                  <TagInput
                    id="tags"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Add tags, press Enter after each"
                    invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Field data-invalid={proofError}>
              <FieldLabel htmlFor="proofUrl">
                Proof <span className="font-normal text-muted-foreground">(optional)</span>
              </FieldLabel>
              <Input
                id="proofUrl"
                type="url"
                inputMode="url"
                className="h-11"
                placeholder="Paste your AI share link"
                aria-invalid={!!errors.proofUrl}
                aria-describedby="proofUrl-hint"
                {...register("proofUrl")}
              />
              <FieldError errors={[errors.proofUrl]} />
              {showShots && <ProofShotsField describedBy="proofUrl-hint" />}
              <FieldDescription id="proofUrl-hint">Gets you the Verified badge. Only our team sees it.</FieldDescription>
            </Field>

            {/* Payments are off for now: every recipe is free */}
            {PAYMENTS_ENABLED && <PricingFields />}

            <Controller
              control={control}
              name="adult"
              render={({ field }) => (
                <Field orientation="horizontal">
                  <Checkbox
                    id="adult"
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                    className="size-5"
                  />
                  <FieldLabel htmlFor="adult" className="font-semibold">
                    Adult content (18+)
                  </FieldLabel>
                </Field>
              )}
            />
          </FieldGroup>

          {footer}
        </div>
      </div>
    </div>
  )
}
