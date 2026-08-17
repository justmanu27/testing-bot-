import { NextResponse } from "next/server";

/**
 * Download screenshot from storage.
 * 
 * By default, fetches from the backend's local storage endpoint.
 * To use cloud storage (S3, GCS, etc.), modify the URL construction below.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path");
  const filename = searchParams.get("filename");

  if (!path) {
    return new NextResponse("Missing path parameter", { status: 400 });
  }

  // Fetch from backend storage endpoint
  const backendUrl = process.env.NEXT_PUBLIC_ROOT_API_URL || "http://localhost:8000";
  const storageUrl = `${backendUrl}/storage/screenshots/${path}`;

  try {
    const response = await fetch(storageUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch screenshot: ${response.statusText}`);
    }

    const buffer = await response.arrayBuffer();
    const headers = new Headers();
    headers.set("Content-Type", "image/png");
    headers.set("Content-Disposition", `attachment; filename="${filename}.png"`);

    return new NextResponse(buffer, {
      headers,
    });
  } catch (error) {
    console.error("Error downloading screenshot:", error);
    return new NextResponse("Failed to download screenshot", { status: 500 });
  }
}
