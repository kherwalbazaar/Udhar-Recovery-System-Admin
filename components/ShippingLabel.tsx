"use client";

import React from "react";
import Barcode from "react-barcode";
import { QRCodeSVG } from "qrcode.react";
import { Printer } from "lucide-react";

export interface ShippingLabelItem {
  skuId: string;
  description: string;
  qty: number;
}

export interface ShippingLabelData {
  serviceType: string;
  courierName: string;
  orderId: string;
  paymentMode: "COD" | "PREPAID";
  zoneCode: string;
  marketplaceName: string;
  awbNumber: string;
  routingCode: string;
  hbdDate: string;
  cpdDate: string;
  customerName: string;
  customerAddress: string[];
  customerPhone: string;
  sellerName: string;
  sellerAddress: string;
  sellerGstin: string;
  items: ShippingLabelItem[];
  sortCode: string;
  printedAt: string;
}

export const DEFAULT_LABEL_DATA: ShippingLabelData = {
  serviceType: "STD",
  courierName: "Kherwal Express",
  orderId: "KB-10001",
  paymentMode: "COD",
  zoneCode: "E",
  marketplaceName: "Kherwal Bazaar",
  awbNumber: "KB10001EXPRESS",
  routingCode: "(Z) BHD/KNT",
  hbdDate: "12 - 12",
  cpdDate: "15 - 12",
  customerName: "BALAKRAM TUDU",
  customerAddress: [
    "Jamsuli, Bahanada, Khunta,",
    "Mayurbhanj, Odisha - 757104",
  ],
  customerPhone: "+91 98765 43210",
  sellerName: "KHERWAL BAZAAR",
  sellerAddress: "Bahanada, Khunta, Mayurbhanj, Odisha - 757104",
  sellerGstin: "21XXXXX0000X1Z5",
  items: [
    {
      skuId: "KB-ITEM-01",
      description: "Kherwal Bazaar Garment Package",
      qty: 1,
    },
  ],
  sortCode: "B4",
  printedAt: "0015 hrs, 12/12/26",
};

interface ShippingLabelProps {
  data?: ShippingLabelData;
  showToolbar?: boolean;
}

export default function ShippingLabel({
  data = DEFAULT_LABEL_DATA,
  showToolbar = true,
}: ShippingLabelProps) {
  const safeAwb = (data.awbNumber || data.orderId || "KHERWALBAZAAR").trim();

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Print Isolation Styles */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-shipping-label,
          #printable-shipping-label * {
            visibility: visible !important;
          }
          #printable-shipping-label {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 4in !important;
            max-width: 4in !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            background: #ffffff !important;
            z-index: 99999 !important;
          }
          @page {
            size: 4in 6in;
            margin: 0.15in;
          }
        }
      `}</style>

      {/* Action Toolbar (Hidden when printing) */}
      {showToolbar && (
        <div className="flex w-full max-w-[420px] items-center justify-between gap-2 print:hidden">
          <span className="text-xs font-medium text-slate-600">
            4×6 Thermal / A4 Shipping Label Preview
          </span>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Label
          </button>
        </div>
      )}

      {/* Printable Label Container */}
      <div
        id="printable-shipping-label"
        className="w-full max-w-[420px] bg-white font-sans text-black shadow-md select-none"
      >
        <div className="border-2 border-black">
          {/* Top Header Row */}
          <div className="grid grid-cols-12 border-b-2 border-black text-xs font-bold">
            <div className="col-span-2 flex items-center justify-center border-r-2 border-black py-1.5 text-sm">
              {data.serviceType}
            </div>
            <div className="col-span-3 flex items-center justify-center border-r-2 border-black px-1 py-1.5 text-center leading-tight">
              {data.courierName}
            </div>
            <div className="col-span-4 flex items-center justify-center border-r-2 border-black px-1 py-1.5 text-center text-[11px] tracking-tight break-all">
              {data.orderId}
            </div>
            <div className="col-span-2 flex items-center justify-center border-r-2 border-black py-1.5 text-xs sm:text-sm">
              {data.paymentMode}
            </div>
            <div className="col-span-1 flex items-center justify-center py-1.5 text-sm">
              {data.zoneCode}
            </div>
          </div>

          {/* Middle Section: Left Vertical Barcode + Right Details */}
          <div className="grid grid-cols-12 border-b-2 border-black">
            {/* Left Vertical Barcode Column */}
            <div className="col-span-3 flex flex-col items-center justify-center overflow-hidden border-r-2 border-black py-3">
              <div className="flex h-full items-center justify-center gap-1">
                {/* Routing Code Rotated */}
                <span
                  className="text-[10px] font-bold tracking-wider whitespace-nowrap"
                  style={{ writingMode: "vertical-rl" }}
                >
                  {data.routingCode}
                </span>

                {/* Scannable Vertical Barcode */}
                <div className="flex h-36 w-10 items-center justify-center overflow-hidden">
                  <div className="-rotate-90 origin-center">
                    <Barcode
                      value={safeAwb}
                      format="CODE128"
                      width={0.95}
                      height={32}
                      displayValue={false}
                      margin={0}
                      background="#ffffff"
                      lineColor="#000000"
                      renderer="svg"
                    />
                  </div>
                </div>

                {/* AWB Number Rotated */}
                <span
                  className="text-[10px] font-bold tracking-wide whitespace-nowrap"
                  style={{ writingMode: "vertical-rl" }}
                >
                  AWB No. {safeAwb}
                </span>
              </div>
            </div>

            {/* Right Column: Marketplace + QR + Dates + Customer Address */}
            <div className="col-span-9 flex flex-col">
              {/* Top Sub-grid: Marketplace/Dates + QR Code */}
              <div className="grid grid-cols-12 border-b-2 border-black">
                <div className="col-span-7 flex flex-col justify-between">
                  <div className="p-2">
                    <p className="text-[11px] font-medium">Ordered through</p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="text-base sm:text-lg font-extrabold italic tracking-tight leading-tight">
                        {data.marketplaceName}
                      </span>
                    </div>
                  </div>

                  {/* HBD / CPD Box */}
                  <div className="w-fit border-t-2 border-r-2 border-black px-2 py-1 text-[11px] font-bold leading-snug">
                    <div>HBD: {data.hbdDate}</div>
                    <div>CPD: {data.cpdDate}</div>
                  </div>
                </div>

                {/* QR Code Box */}
                <div className="col-span-5 flex items-center justify-center border-l-2 border-black p-2 bg-white">
                  <QRCodeSVG
                    value={JSON.stringify({
                      orderId: data.orderId,
                      awb: safeAwb,
                      mode: data.paymentMode,
                    })}
                    size={90}
                    level="M"
                    bgColor="#ffffff"
                    fgColor="#000000"
                  />
                </div>
              </div>

              {/* Customer Shipping Address Block */}
              <div className="flex-1 p-2.5 text-xs leading-relaxed">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-neutral-700">
                  Shipping / Customer Address
                </p>
                <p className="text-[13px] font-bold uppercase">
                  {data.customerName}
                </p>
                {data.customerAddress.map((line, i) => (
                  <p key={i} className="text-[12px] font-medium leading-snug">
                    {line}
                  </p>
                ))}
                <p className="mt-1 text-[12px] font-semibold">
                  Ph: {data.customerPhone}
                </p>
              </div>
            </div>
          </div>

          {/* Seller & GSTIN Block */}
          <div className="border-b-2 border-black px-2 py-1.5 text-[10.5px] leading-snug">
            <p>
              <span className="font-bold">Sold by {data.sellerName}</span>,{" "}
              {data.sellerAddress}
            </p>
            {data.sellerGstin && (
              <p className="mt-0.5 font-semibold">GSTIN: {data.sellerGstin}</p>
            )}
          </div>

          {/* SKU Table Header */}
          <div className="grid grid-cols-12 border-b-2 border-black px-2 py-1 text-[11px] font-bold">
            <div className="col-span-10">SKU ID | Description</div>
            <div className="col-span-2 text-right">QTY</div>
          </div>

          {/* SKU Table Rows */}
          <div className="border-b-2 border-black px-2 py-1.5 text-[11px] space-y-1">
            {data.items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 items-start">
                <div className="col-span-10 pr-2 leading-snug">
                  {idx + 1} | {item.skuId} | {item.description}
                </div>
                <div className="col-span-2 text-right font-bold">
                  {item.qty}
                </div>
              </div>
            ))}
          </div>

          {/* Bottom Barcode & Sort Code */}
          <div className="relative flex flex-col items-center justify-center px-3 pt-2 pb-3 pr-14">
            <p className="mb-1 text-xs font-bold tracking-wider">{safeAwb}</p>

            {/* Scannable Horizontal Barcode */}
            <div className="flex max-w-full items-center justify-center overflow-hidden">
              <Barcode
                value={safeAwb}
                format="CODE128"
                width={1.35}
                height={42}
                displayValue={false}
                margin={0}
                background="#ffffff"
                lineColor="#000000"
                renderer="svg"
              />
            </div>

            {/* Bottom-Right Sort Code Box (e.g., B4) */}
            <div className="absolute right-0 bottom-0 border-t-2 border-l-2 border-black px-3 py-1 text-xl font-extrabold">
              {data.sortCode}
            </div>
          </div>
        </div>

        {/* Footer Outside Border */}
        <div className="mt-1 flex items-center justify-between text-[10.5px] font-medium">
          <span>Not for resale.</span>
          <span>Printed at {data.printedAt}</span>
        </div>
      </div>
    </div>
  );
}
