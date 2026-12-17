"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface DashboardWidgetBoundaryProps {
  widgetTitle: string;
  children: ReactNode;
}

interface DashboardWidgetBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Isolated per-widget error boundary (PROD-006) so a localized widget fault
 * never crashes the rest of the customer workspace and provides isolated retry.
 */
export class DashboardWidgetBoundary extends Component<
  DashboardWidgetBoundaryProps,
  DashboardWidgetBoundaryState
> {
  state: DashboardWidgetBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): DashboardWidgetBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "Unable to render widget content.",
    };
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <Card
          role="alert"
          data-testid={`widget-error-${this.props.widgetTitle.toLowerCase().replace(/\s+/g, "-")}`}
          className="h-full border-[var(--nsr-error-text)]/35 bg-card/95"
        >
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[var(--nsr-error-text)]">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{this.props.widgetTitle} unavailable</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-muted-foreground">
            <p>{this.state.errorMessage}</p>
            <Button type="button" variant="outline" size="sm" onClick={this.handleRetry}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Widget</span>
            </Button>
          </CardContent>
        </Card>
      );
    }

    return this.props.children;
  }
}
