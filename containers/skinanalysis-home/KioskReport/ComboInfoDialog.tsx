"use client";

import { Box, Dialog, IconButton, Typography } from "@mui/material";
import { Icon } from "@iconify/react";
import {
  RADIUS_MD,
  REPORT_BORDER,
  REPORT_GREEN,
  REPORT_LIGHT_GREEN,
  REPORT_MUTED,
} from "./constants";
import {
  dialogRise,
  fadeUp,
  imageReveal,
  PREMIUM_EASE,
  scaleIn,
  staggerDelay,
  successFlash,
} from "./animations";
import type { TravelKit, TravelKitFlavor } from "./types";

type Props = {
  open: boolean;
  kit: TravelKit | null;
  selected: boolean;
  purchaseAvailable: boolean;
  onClose: () => void;
  onToggle: (id: string) => void;
};

function FlavorDetail({ flavor, index }: { flavor: TravelKitFlavor; index: number }) {
  return (
    <Box
      sx={{
        flex: 1,
        minWidth: 0,
        border: `1.5px solid ${REPORT_BORDER}`,
        borderRadius: RADIUS_MD,
        overflow: "hidden",
        bgcolor: "#fff",
        animation: `${scaleIn} 0.4s ${PREMIUM_EASE} both`,
        animationDelay: staggerDelay(index, 80, 120),
      }}
    >
      <Box
        sx={{
          height: 132,
          bgcolor: "#F7FAF8",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderBottom: `1px solid ${REPORT_BORDER}`,
        }}
      >
        <Box
          component="img"
          src={flavor.imageUrl}
          alt={flavor.catalogName}
          sx={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            p: 1,
            animation: `${imageReveal} 0.5s ${PREMIUM_EASE} both`,
            animationDelay: staggerDelay(index, 80, 180),
          }}
        />
      </Box>
      <Box sx={{ p: 1.25 }}>
        <Typography
          sx={{
            fontSize: 14,
            fontWeight: 800,
            color: "#111",
            lineHeight: 1.25,
            minHeight: 36,
          }}
        >
          {flavor.catalogName}
        </Typography>
        <Box sx={{ mt: 0.75, display: "flex", alignItems: "baseline", gap: 0.75, flexWrap: "wrap" }}>
          <Typography sx={{ fontSize: 16, fontWeight: 800, color: REPORT_GREEN }}>
            ₹{flavor.unitPrice}
          </Typography>
          <Typography sx={{ fontSize: 12, fontWeight: 700, color: REPORT_MUTED }}>
            {flavor.weight}
          </Typography>
        </Box>
        <Typography sx={{ mt: 0.75, fontSize: 12, color: "#374151", lineHeight: 1.4 }}>
          {flavor.description}
        </Typography>
      </Box>
    </Box>
  );
}

export default function ComboInfoDialog({
  open,
  kit,
  selected,
  purchaseAvailable,
  onClose,
  onToggle,
}: Props) {
  if (!kit) return null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      disablePortal
      sx={{
        position: "absolute",
        "& .MuiBackdrop-root": { position: "absolute" },
      }}
      PaperProps={{
        sx: {
          width: 640,
          maxWidth: "calc(100% - 40px)",
          maxHeight: "calc(100% - 40px)",
          borderRadius: "14px",
          overflow: "hidden",
          m: 0,
          animation: `${dialogRise} 0.4s ${PREMIUM_EASE} both`,
        },
      }}
    >
      <Box
        sx={{
          position: "relative",
          bgcolor: "#fff",
          p: 2,
          maxHeight: "100%",
          overflowY: "auto",
        }}
      >
        <IconButton
          onClick={onClose}
          sx={{
            position: "absolute",
            top: 8,
            right: 8,
            zIndex: 2,
            bgcolor: "#f3f4f6",
            transition: `transform 0.15s ${PREMIUM_EASE}, background-color 0.15s ease`,
            "&:hover": { bgcolor: "#e5e7eb" },
            "&:active": { transform: "scale(0.92)" },
          }}
        >
          <Icon icon="mdi:close" width={20} />
        </IconButton>

        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            pr: 5,
            mb: 0.5,
            animation: `${fadeUp} 0.4s ${PREMIUM_EASE} both`,
          }}
        >
          <Icon icon="mdi:leaf" width={22} color={REPORT_GREEN} />
          <Typography sx={{ fontSize: 20, fontWeight: 800, color: "#111", lineHeight: 1.2 }}>
            Indushemp combo
          </Typography>
        </Box>
        <Typography
          sx={{
            fontSize: 14,
            fontWeight: 700,
            color: REPORT_GREEN,
            mb: 0.25,
            pl: "30px",
            animation: `${fadeUp} 0.4s ${PREMIUM_EASE} 0.05s both`,
          }}
        >
          {kit.title}
        </Typography>
        <Typography
          sx={{
            fontSize: 13,
            color: REPORT_MUTED,
            mb: 1.5,
            pl: "30px",
            animation: `${fadeUp} 0.4s ${PREMIUM_EASE} 0.1s both`,
          }}
        >
          Two hemp lip balms packed as one · {kit.volumeLabel} · machine vend
        </Typography>

        <Box sx={{ display: "flex", alignItems: "stretch", gap: 1, mb: 1.5 }}>
          <FlavorDetail flavor={kit.flavorA} index={0} />
          <Box
            sx={{
              alignSelf: "center",
              width: 28,
              height: 28,
              borderRadius: "50%",
              bgcolor: REPORT_LIGHT_GREEN,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Icon icon="mdi:plus" width={16} color={REPORT_GREEN} />
          </Box>
          <FlavorDetail flavor={kit.flavorB} index={1} />
        </Box>

        <Box
          sx={{
            mb: 1.5,
            px: 1.25,
            py: 1,
            borderRadius: RADIUS_MD,
            bgcolor: REPORT_LIGHT_GREEN,
            border: `1px solid ${REPORT_BORDER}`,
          }}
        >
          <Typography sx={{ fontSize: 12, fontWeight: 800, color: REPORT_GREEN, mb: 0.5 }}>
            How to use
          </Typography>
          <Typography sx={{ fontSize: 12, color: "#374151", lineHeight: 1.4 }}>
            {kit.flavorA.productUse}
          </Typography>
        </Box>

        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            mb: 1.5,
            px: 0.5,
          }}
        >
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: REPORT_MUTED }}>
              Pair weight {kit.volumeLabel}
            </Typography>
            <Typography sx={{ fontSize: 12, color: REPORT_MUTED }}>
              Each balm ₹{kit.flavorA.unitPrice}
            </Typography>
          </Box>
          <Typography sx={{ fontSize: 22, fontWeight: 800, color: REPORT_GREEN }}>
            ₹{kit.price}
          </Typography>
        </Box>

        <Box
          component="button"
          type="button"
          disabled={!purchaseAvailable}
          onClick={() => {
            if (!purchaseAvailable) return;
            onToggle(kit.id);
            onClose();
          }}
          sx={{
            width: "100%",
            height: 48,
            m: 0,
            border: 0,
            borderRadius: "12px",
            cursor: purchaseAvailable ? "pointer" : "not-allowed",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 1,
            bgcolor: !purchaseAvailable ? "#E5E7EB" : selected ? "#E8F5E9" : REPORT_GREEN,
            color: !purchaseAvailable ? "#6B7280" : selected ? REPORT_GREEN : "#fff",
            fontSize: 16,
            fontWeight: 800,
            fontFamily: "inherit",
            opacity: purchaseAvailable ? 1 : 0.7,
            animation: selected ? `${successFlash} 0.7s ${PREMIUM_EASE}` : `${fadeUp} 0.4s ${PREMIUM_EASE} 0.2s both`,
            "&:active": purchaseAvailable ? { transform: "scale(0.98)" } : undefined,
          }}
        >
          <Icon
            icon={selected ? "mdi:close" : "mdi:cart-outline"}
            width={20}
            color={!purchaseAvailable ? "#6B7280" : selected ? REPORT_GREEN : "#fff"}
          />
          {!purchaseAvailable
            ? "Not loaded in the machine"
            : selected
              ? "Remove"
              : `Add combo – ₹${kit.price}`}
        </Box>
      </Box>
    </Dialog>
  );
}
