import * as React from "react";
import SignatureCanvas from "react-signature-canvas";
import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { FormField } from "components/Form/FormField";

interface Props {
  takeSignature(ref: SignatureCanvas): void;
}

export const SignatureBlock: React.FC<Props> = ({ takeSignature }) => {
  const [signatureRef, setSignatureRef] = React.useState<SignatureCanvas>();
  const container = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (!signatureRef || !container.current) return;
    const box = container.current;
    const canvas = signatureRef.getCanvas();
    // The signature pad measures pointer locations in CSS pixels. Keep the
    // bitmap the same size and redraw the strokes after a change of width.
    const resize = () => {
      const width = box.clientWidth;
      if (!width || width === canvas.width) return;
      const strokes = signatureRef.toData();
      // Repeated rotations must not keep shrinking an already fitting signature.
      let right = 0;
      for (const stroke of strokes) for (const point of stroke) right = Math.max(right, point.x + 2);
      const scale = right > width ? Math.max(1, width - 2) / right : 1;
      canvas.width = width;
      signatureRef.fromData(strokes.map(stroke => stroke.map(point => ({
        ...point, x: point.x * scale, y: point.y * scale,
      }))));
    };
    resize();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", resize);
      return () => window.removeEventListener("resize", resize);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    return () => observer.disconnect();
  }, [signatureRef]);

  const clearSignature = React.useCallback(() => {
    signatureRef && signatureRef.clear();
  }, [signatureRef]);

  React.useEffect(() => {
    takeSignature(signatureRef)
  }, [signatureRef]);

  const validate = React.useCallback(() => {
    if (!signatureRef || signatureRef.isEmpty()) {
      return "Signature required to proceed";
    }
  }, [signatureRef]);
  
  return (
    <>
      <Grid size={{ xs: 12 }}>
        <Typography variant="subtitle1" align="left">Please sign below</Typography>
      </Grid>
      <Grid size={{ xs: 12 }} sx={{ minWidth: 0 }}>
        <div ref={container} style={{ maxWidth: 1000, border: "1px solid var(--color-text-secondary)", borderRadius: 4 }}>
          <SignatureCanvas ref={setSignatureRef} clearOnResize={false} canvasProps={{
            height: 250, width: 1000, "aria-label": "Signature",
            style: { display: "block", background: "white", colorScheme: "light", maxWidth: "100%" },
          }} />
        </div>
        <Button type="button" variant="outlined" sx={{ mt: 1 }} onClick={clearSignature}>Reset Signature</Button>
      </Grid>
      <FormField
        fieldName={"signature"}
        validate={validate}
      />
    </>
  );
};
