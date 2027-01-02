"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Checkbox, Typography } from "@mui/material";
import { Icon } from "@iconify/react";
import {
  HEADING_SIZE,
  HEADING_WEIGHT,
  PAGE_PADDING_X,
  RADIUS_LG,
  RADIUS_MD,
  REPORT_BORDER,
  REPORT_GREEN,
  SECTION_GAP,
  TRAVEL_CARD_HEIGHT,
  TRAVEL_GRID_GAP,
  TRAVEL_KITS,
} from "./constants";
import { fadeUp, scaleIn, infoGlow, imageReveal, PREMIUM_EASE, staggerDelay } from "./animations";
import type { AssignedComboSlot } from "@/lib/indushemp-combos";
import type { TravelKit } from "./types";
import ComboInfoDialog from "./ComboInfoDialog";

type Props = {
  selectedIds: string[];
  comboSlots: Record<string, AssignedComboSlot>;
  onToggle: (id: string) => void;
  /** When set, section is the expanded combos panel with a back control. */
  onBack?: () => void;
};

function ComboCard({
  kit,
  index,
  checked,
  purchaseAvailable,
  onToggle,
  onInfo,
}: {
  kit: TravelKit;
  index: number;
  checked: boolean;
  purchaseAvailable: boolean;
  onToggle: (id: string) => void;
  onInfo: (kit: TravelKit) => void;
}) {
  return (
    <Box
      onClick={() => {
        if (!purchaseAvailable) return;
        onToggle(kit.id);
      }}
      sx={{
        position: "relative",
        border: `1.5px solid ${checked ? REPORT_GREEN : REPORT_BORDER}`,
        borderRadius: RADIUS_MD,
        overflow: "hidden",
        height: TRAVEL_CARD_HEIGHT,
        width: "100%",
        cursor: purchaseAvailable ? "pointer" : "not-allowed",
        boxSizing: "border-box",
        bgcolor: "#fff",
        animation: `${scaleIn} 0.4s ease-out both`,
        animationDelay: staggerDelay(index, 70, 360),
        transition: "transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease",
        boxShadow: checked
          ? "0 6px 16px rgba(47, 93, 70, 0.16)"
          : "0 1px 4px rgba(0,0,0,0.05)",
        filter: purchaseAvailable ? "none" : "saturate(0.75) brightness(1.02)",
        "&:active": purchaseAvailable ? { transform: "scale(0.97)" } : undefined,
      }}
    >
      {purchaseAvailable ? (
        <Checkbox
          checked={checked}
          onChange={() => onToggle(kit.id)}
          onClick={(e) => e.stopPropagation()}
          sx={{
            position: "absolute",
            top: 4,
            left: 4,
            p: 0,
            zIndex: 2,
            color: REPORT_GREEN,
            bgcolor: "rgba(255,255,255,0.75)",
            borderRadius: 0.5,
            "& .MuiSvgIcon-root": { fontSize: 20 },
            "&.Mui-checked": { color: REPORT_GREEN },
          }}
        />
      ) : (
        <Box
          sx={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 2,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "3px",
            px: "8px",
            py: "6px",
            minWidth: "72px",
            borderRadius: "10px",
            background: "linear-gradient(145deg, rgba(99,102,241,0.94) 0%, rgba(79,70,229,0.96) 100%)",
            boxShadow: "0 4px 14px rgba(79,70,229,0.35), inset 0 1px 0 rgba(255,255,255,0.25)",
            border: "1px solid rgba(255,255,255,0.2)",
            backdropFilter: "blur(4px)",
          }}
        >
          <Icon icon="mdi:package-variant" width={14} color="#E0E7FF" />
          <Typography
            sx={{
              color: "#fff",
              fontSize: 9,
              fontWeight: 800,
              letterSpacing: "0.08em",
              lineHeight: 1,
              textTransform: "uppercase",
            }}
          >
            Not loaded
          </Typography>
          <Typography
            sx={{
              color: "rgba(224,231,255,0.92)",
              fontSize: 8,
              fontWeight: 600,
              lineHeight: 1,
              whiteSpace: "nowrap",
            }}
          >
            Empty
          </Typography>
        </Box>
      )}

      <Box
        component="button"
        type="button"
        aria-label={`Product info for ${kit.title}`}
        onClick={(e) => {
          e.stopPropagation();
          onInfo(kit);
        }}
        sx={{
          position: "absolute",
          top: 6,
          right: 6,
          zIndex: 3,
          width: 26,
          height: 26,
          m: 0,
          p: 0,
          border: `1px solid ${REPORT_BORDER}`,
          borderRadius: "50%",
          bgcolor: "rgba(255,255,255,0.95)",
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          animation: `${infoGlow} 3.6s ease-in-out infinite`,
          transition: `transform 0.15s ${PREMIUM_EASE}`,
          "&:active": { transform: "scale(0.9)" },
        }}
      >
        <Icon icon="mdi:information-outline" width={16} color={REPORT_GREEN} />
      </Box>

      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "108px",
          px: "6px",
          pt: "6px",
          gap: "4px",
          bgcolor: "#F7FAF8",
        }}
      >
        <Box
          component="img"
          src={kit.flavorA.imageUrl}
          alt={kit.flavorA.name}
          sx={{
            width: "46%",
            height: "100%",
            objectFit: "contain",
            animation: `${imageReveal} 0.55s ${PREMIUM_EASE} both`,
            animationDelay: staggerDelay(index, 80, 360),
          }}
        />
        <Typography sx={{ fontSize: 14, fontWeight: 800, color: REPORT_GREEN, flexShrink: 0 }}>
          +
        </Typography>
        <Box
          component="img"
          src={kit.flavorB.imageUrl}
          alt={kit.flavorB.name}
          sx={{
            width: "46%",
            height: "100%",
            objectFit: "contain",
            animation: `${imageReveal} 0.55s ${PREMIUM_EASE} both`,
            animationDelay: staggerDelay(index, 80, 420),
          }}
        />
      </Box>

      <Box
        sx={{
          px: "8px",
          pb: "7px",
          pt: "5px",
          textAlign: "center",
        }}
      >
        <Typography
          sx={{
            fontSize: 12,
            fontWeight: 800,
            color: "#111",
            lineHeight: 1.15,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {kit.flavorA.name}
        </Typography>
        <Typography
          sx={{
            fontSize: 12,
            fontWeight: 800,
            color: "#111",
            lineHeight: 1.15,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {kit.flavorB.name}
        </Typography>
        <Box sx={{ mt: "2px", display: "flex", alignItems: "baseline", justifyContent: "center", gap: 0.75 }}>
          <Typography sx={{ fontSize: 16, fontWeight: 900, color: "#C62828", lineHeight: 1.1 }}>
            ₹{kit.price}
          </Typography>
          <Typography sx={{ fontSize: 11, fontWeight: 700, color: REPORT_GREEN, lineHeight: 1.1 }}>
            {kit.volumeLabel}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}

export default function TravelKitsSection({
  selectedIds,
  comboSlots,
  onToggle,
  onBack,
}: Props) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const [infoKit, setInfoKit] = useState<TravelKit | null>(null);
  const loadedSlotIds = Array.from(
    new Set(
      TRAVEL_KITS.map((kit) => comboSlots[kit.id]?.slotId).filter(
        (slotId): slotId is number => Boolean(slotId)
      )
    )
  ).sort((a, b) => a - b);
  const anyComboLoaded = loadedSlotIds.length > 0;

  const syncScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const card = el.querySelector("[data-combo-card]") as HTMLElement | null;
    const step = (card?.offsetWidth || 1) + TRAVEL_GRID_GAP;
    const index = Math.max(0, Math.min(TRAVEL_KITS.length - 1, Math.round(el.scrollLeft / step)));
    setActiveIndex(index);
    setAtStart(el.scrollLeft <= 8);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    syncScrollState();
    el.addEventListener("scroll", syncScrollState, { passive: true });
    return () => el.removeEventListener("scroll", syncScrollState);
  }, [syncScrollState]);

  const scrollToIndex = (index: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    const card = el.querySelector("[data-combo-card]") as HTMLElement | null;
    const step = (card?.offsetWidth || 1) + TRAVEL_GRID_GAP;
    el.scrollTo({ left: Math.max(0, index) * step, behavior: "smooth" });
  };

  const statusLabel = anyComboLoaded
    ? `Vends from slot ${loadedSlotIds.join(", ")}`
    : "Load a packed pair in a slot";

  const unavailableMessage =
    "Only the packed pair currently loaded in the machine can be purchased. It vends as one product.";

  return (
    <>
    <Box
      sx={{
        px: `${PAGE_PADDING_X}px`,
        py: `${SECTION_GAP / 2}px`,
        flexShrink: 0,
        animation: `${fadeUp} 0.5s ease-out 0.3s both`,
      }}
    >
      <Box
        sx={{
          border: `1px solid ${REPORT_BORDER}`,
          borderRadius: RADIUS_LG,
          px: "10px",
          py: "8px",
          boxSizing: "border-box",
          opacity: 1,
          background: "linear-gradient(180deg, #F7FBF6 0%, #FFFFFF 48%)",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            mb: "6px",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
            {onBack ? (
              <Box
                component="button"
                type="button"
                onClick={onBack}
                aria-label="Back to report"
                sx={{
                  border: `1px solid ${REPORT_BORDER}`,
                  bgcolor: "#fff",
                  width: 32,
                  height: 32,
                  borderRadius: "8px",
                  p: 0,
                  m: 0,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  "&:active": { transform: "scale(0.96)" },
                }}
              >
                <Icon icon="mdi:arrow-left" width={18} color={REPORT_GREEN} />
              </Box>
            ) : null}
            <Icon icon="mdi:leaf" width={18} color={REPORT_GREEN} />
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontSize: HEADING_SIZE,
                  fontWeight: HEADING_WEIGHT,
                  color: "#111",
                  lineHeight: 1.15,
                  textTransform: "uppercase",
                }}
              >
                Indushemp Combos
              </Typography>
              <Typography sx={{ fontSize: 12, color: REPORT_GREEN, fontWeight: 600, lineHeight: 1.2 }}>
                Packed pair vends as one product
              </Typography>
            </Box>
          </Box>
          <Typography
            sx={{
              fontSize: 13,
              color: anyComboLoaded ? REPORT_GREEN : "#5B6B8A",
              fontWeight: 600,
              lineHeight: 1.2,
              whiteSpace: "nowrap",
            }}
          >
            {statusLabel}
          </Typography>
        </Box>

        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            mb: "8px",
            px: "10px",
            py: "7px",
            borderRadius: RADIUS_MD,
            background: anyComboLoaded
              ? "linear-gradient(135deg, #F3F7F1 0%, #EAF3EA 100%)"
              : "linear-gradient(135deg, #EEF2FF 0%, #F5F3FF 100%)",
            border: anyComboLoaded ? "1px solid #C5D5C8" : "1px solid #C7D2FE",
          }}
        >
          <Icon
            icon={anyComboLoaded ? "mdi:package-variant-closed" : "mdi:package-variant"}
            width={16}
            color={anyComboLoaded ? REPORT_GREEN : "#6366F1"}
          />
          <Typography
            sx={{
              fontSize: 13,
              color: anyComboLoaded ? "#244A38" : "#4338CA",
              lineHeight: 1.35,
              fontWeight: 500,
            }}
          >
            {unavailableMessage}
          </Typography>
        </Box>

        <Box sx={{ position: "relative", px: "28px" }}>
          <Box
            component="button"
            type="button"
            aria-label="Previous combinations"
            disabled={atStart}
            onClick={() => scrollToIndex(activeIndex - 1)}
            sx={{
              position: "absolute",
              left: -2,
              top: "42%",
              transform: "translateY(-50%)",
              zIndex: 3,
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: `1px solid ${REPORT_BORDER}`,
              bgcolor: "#fff",
              p: 0,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: atStart ? "default" : "pointer",
              opacity: atStart ? 0.35 : 1,
              boxShadow: "0 2px 8px rgba(47,93,70,0.12)",
              "&:active": atStart ? undefined : { transform: "translateY(-50%) scale(0.94)" },
            }}
          >
            <Icon icon="mdi:chevron-left" width={22} color={REPORT_GREEN} />
          </Box>
          <Box
            component="button"
            type="button"
            aria-label="Next combinations"
            disabled={atEnd}
            onClick={() => scrollToIndex(activeIndex + 1)}
            sx={{
              position: "absolute",
              right: -2,
              top: "42%",
              transform: "translateY(-50%)",
              zIndex: 3,
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: `1px solid ${REPORT_BORDER}`,
              bgcolor: "#fff",
              p: 0,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: atEnd ? "default" : "pointer",
              opacity: atEnd ? 0.35 : 1,
              boxShadow: "0 2px 8px rgba(47,93,70,0.12)",
              "&:active": atEnd ? undefined : { transform: "translateY(-50%) scale(0.94)" },
            }}
          >
            <Icon icon="mdi:chevron-right" width={22} color={REPORT_GREEN} />
          </Box>

          <Box
            ref={scrollerRef}
            sx={{
              display: "flex",
              gap: `${TRAVEL_GRID_GAP}px`,
              overflowX: "auto",
              scrollSnapType: "x mandatory",
              scrollBehavior: "smooth",
              WebkitOverflowScrolling: "touch",
              pb: "4px",
              mx: "-2px",
              px: "2px",
              "&::-webkit-scrollbar": { display: "none" },
              scrollbarWidth: "none",
            }}
          >
            {TRAVEL_KITS.map((kit, index) => {
              const purchaseAvailable = Boolean(comboSlots[kit.id]);
              const checked = purchaseAvailable && selectedIds.includes(kit.id);
              return (
                <Box
                  key={kit.id}
                  data-combo-card
                  sx={{
                    flex: "0 0 44%",
                    minWidth: 0,
                    scrollSnapAlign: "start",
                  }}
                >
                  <ComboCard
                    kit={kit}
                    index={index}
                    checked={checked}
                    purchaseAvailable={purchaseAvailable}
                    onToggle={onToggle}
                    onInfo={setInfoKit}
                  />
                </Box>
              );
            })}
          </Box>

          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "6px",
              mt: "8px",
            }}
          >
            {TRAVEL_KITS.map((kit, index) => (
              <Box
                key={kit.id}
                component="button"
                type="button"
                aria-label={`Show combination ${index + 1}`}
                onClick={() => scrollToIndex(index)}
                sx={{
                  width: index === activeIndex ? 18 : 8,
                  height: 8,
                  p: 0,
                  border: 0,
                  borderRadius: "8px",
                  bgcolor: index === activeIndex ? REPORT_GREEN : "#C5D5C8",
                  cursor: "pointer",
                  transition: "width 0.2s ease, background-color 0.2s ease",
                }}
              />
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
    <ComboInfoDialog
      open={Boolean(infoKit)}
      kit={infoKit}
      selected={Boolean(infoKit && selectedIds.includes(infoKit.id))}
      purchaseAvailable={Boolean(infoKit && comboSlots[infoKit.id])}
      onClose={() => setInfoKit(null)}
      onToggle={onToggle}
    />
    </>
  );
}
