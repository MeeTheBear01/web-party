#include "UI/FishingHUD.h"
#include "Core/FishingPlayerState.h"
#include "Fishing/FishingComponent.h"
#include "Fishing/FishingInventoryComponent.h"
#include "Fishing/FishingLineComponent.h"
#include "Fishing/FishingRodComponent.h"
#include "Player/FishingCharacter.h"
#include "Player/FishingPlayerController.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/LocalPlayer.h"
#include "Styling/CoreStyle.h"
#include "Styling/SlateBrush.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Widgets/SCompoundWidget.h"
#include "Widgets/SOverlay.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Layout/SBackgroundBlur.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SSpacer.h"
#include "Widgets/Text/STextBlock.h"
#include "Widgets/SLeafWidget.h"

namespace
{
    struct FHUDViewState
    {
        int32 PlayerIdx = 0;
        FString CameraTag = TEXT("3P");
        int32 FishCount = 0;
        float TotalWeightKg = 0.0f;

        EFishingState State = EFishingState::IDLE;
        bool bRoundCompleted = false;
        FString StatusText = TEXT("READY TO CAST");
        FString ActionKey = TEXT("SPACE");
        bool bShowKeycap = true;
        FLinearColor StatusDotColor = FLinearColor(0.22f, 0.84f, 1.0f, 1.0f);

        float DepthM = 6.4f;
        FString Heading = TEXT("E");

        float Tension = 0.0f;
        float TimingPos = 0.5f;
        float ZoneStart = 0.35f;
        float ZoneEnd = 0.65f;
        float FightProgress = 0.0f;
        int32 PullsRemaining = 5;

        FString CatchFishName;
        float CatchWeightKg = 0.0f;
        FString CatchReward;
        float TimeSec = 0.0f;
    };

    // Custom crisp vector-icon & progress-bar Slate leaf widgets (anti-aliased at native DPI!)
    class SFishingIconWidget : public SLeafWidget
    {
    public:
        enum class EIconType { Fish, Hook, Wave, Compass, Dot };

        SLATE_BEGIN_ARGS(SFishingIconWidget)
            : _IconType(EIconType::Fish)
            , _Size(18.0f)
            , _Color(FLinearColor::White)
        {}
            SLATE_ARGUMENT(EIconType, IconType)
            SLATE_ARGUMENT(float, Size)
            SLATE_ATTRIBUTE(FSlateColor, Color)
        SLATE_END_ARGS()

        void Construct(const FArguments& InArgs)
        {
            IconType = InArgs._IconType;
            Size = InArgs._Size;
            ColorAttr = InArgs._Color;
        }

        virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(Size, Size); }

        virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& AllottedGeometry, const FSlateRect& MyCullingRect,
            FSlateWindowElementList& OutDrawElements, int32 LayerId, const FWidgetStyle& InWidgetStyle, bool bParentEnabled) const override
        {
            const FLinearColor Col = ColorAttr.Get().GetSpecifiedColor();
            const FVector2D Sz = AllottedGeometry.GetLocalSize();
            const float CX = Sz.X * 0.5f;
            const float CY = Sz.Y * 0.5f;
            const float S = FMath::Min(Sz.X, Sz.Y) / 20.0f;

            if (IconType == EIconType::Dot)
            {
                const FSlateRoundedBoxBrush DotBrush(Col, 4.0f * S);
                FSlateDrawElement::MakeBox(
                    OutDrawElements, LayerId,
                    AllottedGeometry.ToPaintGeometry(FVector2D(10.0f * S, 10.0f * S), FSlateLayoutTransform(FVector2D(CX - 5.0f * S, CY - 5.0f * S))),
                    &DotBrush, ESlateDrawEffect::None, Col
                );
                return LayerId + 1;
            }
            if (IconType == EIconType::Fish)
            {
                const FSlateRoundedBoxBrush BodyBrush(Col, 4.5f * S);
                FSlateDrawElement::MakeBox(
                    OutDrawElements, LayerId,
                    AllottedGeometry.ToPaintGeometry(FVector2D(12.5f * S, 8.2f * S), FSlateLayoutTransform(FVector2D(CX - 5.0f * S, CY - 4.1f * S))),
                    &BodyBrush, ESlateDrawEffect::None, Col
                );
                TArray<FVector2D> Tail = {
                    FVector2D(CX - 4.0f * S, CY),
                    FVector2D(CX - 9.2f * S, CY - 4.5f * S),
                    FVector2D(CX - 9.2f * S, CY + 4.5f * S),
                    FVector2D(CX - 4.0f * S, CY)
                };
                FSlateDrawElement::MakeLines(OutDrawElements, LayerId, AllottedGeometry.ToPaintGeometry(), Tail, ESlateDrawEffect::None, Col, true, 2.2f * S);
                const FSlateRoundedBoxBrush EyeBrush(FLinearColor(0.03f, 0.12f, 0.24f, 1.0f), 1.5f * S);
                FSlateDrawElement::MakeBox(
                    OutDrawElements, LayerId + 1,
                    AllottedGeometry.ToPaintGeometry(FVector2D(2.4f * S, 2.4f * S), FSlateLayoutTransform(FVector2D(CX + 3.0f * S, CY - 1.6f * S))),
                    &EyeBrush, ESlateDrawEffect::None, FLinearColor(0.03f, 0.12f, 0.24f, 1.0f)
                );
                return LayerId + 2;
            }
            if (IconType == EIconType::Hook)
            {
                TArray<FVector2D> HookPts = {
                    FVector2D(CX + 1.5f * S, CY - 7.5f * S),
                    FVector2D(CX + 1.5f * S, CY + 4.0f * S),
                    FVector2D(CX - 0.5f * S, CY + 7.2f * S),
                    FVector2D(CX - 4.2f * S, CY + 7.0f * S),
                    FVector2D(CX - 6.2f * S, CY + 3.8f * S),
                    FVector2D(CX - 4.4f * S, CY + 1.0f * S),
                    FVector2D(CX - 2.6f * S, CY + 2.8f * S)
                };
                FSlateDrawElement::MakeLines(OutDrawElements, LayerId, AllottedGeometry.ToPaintGeometry(), HookPts, ESlateDrawEffect::None, Col, true, 1.9f * S);
                return LayerId + 1;
            }
            if (IconType == EIconType::Wave)
            {
                for (int32 Row = 0; Row < 2; ++Row)
                {
                    const float OY = CY + (Row == 0 ? -2.8f : 2.8f) * S;
                    TArray<FVector2D> Pts;
                    for (int32 i = 0; i <= 12; ++i)
                    {
                        const float T = static_cast<float>(i) / 12.0f;
                        Pts.Emplace(FMath::Lerp(CX - 8.0f * S, CX + 8.0f * S, T), OY + FMath::Sin(T * PI * 2.0f) * 2.4f * S);
                    }
                    FSlateDrawElement::MakeLines(OutDrawElements, LayerId, AllottedGeometry.ToPaintGeometry(), Pts, ESlateDrawEffect::None, Col, true, 1.9f * S);
                }
                return LayerId + 1;
            }
            // Compass arrow
            TArray<FVector2D> ArrowPts = {
                FVector2D(CX + 6.0f * S, CY - 6.0f * S),
                FVector2D(CX - 6.5f * S, CY - 1.0f * S),
                FVector2D(CX - 1.0f * S, CY + 1.0f * S),
                FVector2D(CX + 1.0f * S, CY + 6.5f * S),
                FVector2D(CX + 6.0f * S, CY - 6.0f * S)
            };
            FSlateDrawElement::MakeLines(OutDrawElements, LayerId, AllottedGeometry.ToPaintGeometry(), ArrowPts, ESlateDrawEffect::None, Col, true, 2.0f * S);
            return LayerId + 1;
        }

    private:
        EIconType IconType = EIconType::Fish;
        float Size = 18.0f;
        TAttribute<FSlateColor> ColorAttr;
    };

    // Custom Slate Timing Bar + Gold Fight Progress Bar matching the AAA mockup
    class SFishingTimingBar : public SLeafWidget
    {
    public:
        SLATE_BEGIN_ARGS(SFishingTimingBar) {}
            SLATE_ARGUMENT(const FHUDViewState*, State)
        SLATE_END_ARGS()

        void Construct(const FArguments& InArgs) { StatePtr = InArgs._State; }

        virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(360.0f, 44.0f); }

        virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& AllottedGeometry, const FSlateRect& MyCullingRect,
            FSlateWindowElementList& OutDrawElements, int32 LayerId, const FWidgetStyle& InWidgetStyle, bool bParentEnabled) const override
        {
            if (!StatePtr) return LayerId;
            const FVector2D Sz = AllottedGeometry.GetLocalSize();
            const float BarW = Sz.X;
            const float TimingH = 22.0f;

            // Track background
            const FSlateRoundedBoxBrush TrackBrush(FLinearColor(0.04f, 0.14f, 0.26f, 0.90f), 6.0f, FLinearColor(0.75f, 0.92f, 1.0f, 0.65f), 1.3f);
            FSlateDrawElement::MakeBox(
                OutDrawElements, LayerId,
                AllottedGeometry.ToPaintGeometry(FVector2D(BarW, TimingH), FSlateLayoutTransform(FVector2D(0.0f, 2.0f))),
                &TrackBrush, ESlateDrawEffect::None, FLinearColor::White
            );

            // Green sweet-spot zone
            const float ZX = BarW * StatePtr->ZoneStart;
            const float ZW = FMath::Max(8.0f, BarW * (StatePtr->ZoneEnd - StatePtr->ZoneStart));
            const bool bInZone = (StatePtr->TimingPos >= StatePtr->ZoneStart && StatePtr->TimingPos <= StatePtr->ZoneEnd);
            const FLinearColor ZoneCol = bInZone
                ? FLinearColor(0.20f, 0.96f, 0.58f, 0.98f)
                : FLinearColor(0.16f, 0.86f, 0.50f, 0.88f);
            const FSlateRoundedBoxBrush ZoneBrush(ZoneCol, 4.0f);
            FSlateDrawElement::MakeBox(
                OutDrawElements, LayerId + 1,
                AllottedGeometry.ToPaintGeometry(FVector2D(ZW, TimingH - 4.0f), FSlateLayoutTransform(FVector2D(ZX, 4.0f))),
                &ZoneBrush, ESlateDrawEffect::None, ZoneCol
            );

            // Quarter ticks
            const FSlateRoundedBoxBrush TickBrush(FLinearColor(1.0f, 1.0f, 1.0f, 0.35f), 0.0f);
            for (int32 i = 1; i <= 3; ++i)
            {
                const float TX = BarW * (i * 0.25f);
                FSlateDrawElement::MakeBox(
                    OutDrawElements, LayerId + 2,
                    AllottedGeometry.ToPaintGeometry(FVector2D(1.5f, TimingH - 8.0f), FSlateLayoutTransform(FVector2D(TX, 6.0f))),
                    &TickBrush, ESlateDrawEffect::None, FLinearColor(1.0f, 1.0f, 1.0f, i == 2 ? 0.65f : 0.30f)
                );
            }

            // Golden I-beam cursor needle
            const float CX = FMath::Clamp(BarW * StatePtr->TimingPos, 4.0f, BarW - 4.0f);
            const FLinearColor NeedleCol = bInZone ? FLinearColor(1.0f, 0.86f, 0.22f, 1.0f) : FLinearColor::White;
            const FSlateRoundedBoxBrush NeedleBrush(NeedleCol, 2.0f);
            FSlateDrawElement::MakeBox(
                OutDrawElements, LayerId + 3,
                AllottedGeometry.ToPaintGeometry(FVector2D(5.0f, TimingH + 6.0f), FSlateLayoutTransform(FVector2D(CX - 2.5f, -1.0f))),
                &NeedleBrush, ESlateDrawEffect::None, NeedleCol
            );
            FSlateDrawElement::MakeBox(
                OutDrawElements, LayerId + 3,
                AllottedGeometry.ToPaintGeometry(FVector2D(11.0f, 3.0f), FSlateLayoutTransform(FVector2D(CX - 5.5f, -2.0f))),
                &NeedleBrush, ESlateDrawEffect::None, NeedleCol
            );
            FSlateDrawElement::MakeBox(
                OutDrawElements, LayerId + 3,
                AllottedGeometry.ToPaintGeometry(FVector2D(11.0f, 3.0f), FSlateLayoutTransform(FVector2D(CX - 5.5f, TimingH + 3.0f))),
                &NeedleBrush, ESlateDrawEffect::None, NeedleCol
            );

            // Bottom gold progress pill
            const float PY = TimingH + 12.0f;
            const float PH = 10.0f;
            const FSlateRoundedBoxBrush ProgBg(FLinearColor(0.03f, 0.12f, 0.22f, 0.90f), 5.0f, FLinearColor(0.75f, 0.92f, 1.0f, 0.55f), 1.0f);
            FSlateDrawElement::MakeBox(
                OutDrawElements, LayerId + 1,
                AllottedGeometry.ToPaintGeometry(FVector2D(BarW, PH), FSlateLayoutTransform(FVector2D(0.0f, PY))),
                &ProgBg, ESlateDrawEffect::None, FLinearColor::White
            );
            if (StatePtr->FightProgress > 0.01f)
            {
                const float PW = FMath::Max(10.0f, BarW * FMath::Clamp(StatePtr->FightProgress, 0.0f, 1.0f));
                const FSlateRoundedBoxBrush GoldFill(FLinearColor(1.0f, 0.84f, 0.22f, 1.0f), 5.0f);
                FSlateDrawElement::MakeBox(
                    OutDrawElements, LayerId + 2,
                    AllottedGeometry.ToPaintGeometry(FVector2D(PW, PH), FSlateLayoutTransform(FVector2D(0.0f, PY))),
                    &GoldFill, ESlateDrawEffect::None, FLinearColor(1.0f, 0.84f, 0.22f, 1.0f)
                );
            }
            return LayerId + 4;
        }

    private:
        const FHUDViewState* StatePtr = nullptr;
    };

    class SFishingSlateHUD : public SCompoundWidget
    {
    public:
        SLATE_BEGIN_ARGS(SFishingSlateHUD) {}
        SLATE_END_ARGS()

        FHUDViewState View;

        void Construct(const FArguments& InArgs)
        {
            const FSlateFontInfo Bold14 = FCoreStyle::GetDefaultFontStyle("Bold", 13);
            const FSlateFontInfo Bold12 = FCoreStyle::GetDefaultFontStyle("Bold", 11);
            const FSlateFontInfo Bold16 = FCoreStyle::GetDefaultFontStyle("Bold", 16);
            const FSlateFontInfo Reg11  = FCoreStyle::GetDefaultFontStyle("Regular", 10);

            CardBrush = MakeShared<FSlateRoundedBoxBrush>(
                FLinearColor(0.03f, 0.16f, 0.30f, 0.78f), 14.0f,
                FLinearColor(0.32f, 0.86f, 1.00f, 0.90f), 1.6f
            );
            BadgeBrush = MakeShared<FSlateRoundedBoxBrush>(
                FLinearColor(0.14f, 0.62f, 0.88f, 0.85f), 7.0f,
                FLinearColor(0.65f, 0.94f, 1.00f, 0.90f), 1.2f
            );
            CamPillBrush = MakeShared<FSlateRoundedBoxBrush>(
                FLinearColor(0.04f, 0.14f, 0.28f, 0.65f), 6.0f,
                FLinearColor(0.75f, 0.92f, 1.00f, 0.55f), 1.0f
            );
            KeycapBrush = MakeShared<FSlateRoundedBoxBrush>(
                FLinearColor(0.04f, 0.12f, 0.24f, 0.90f), 5.0f,
                FLinearColor(0.85f, 0.95f, 1.00f, 0.85f), 1.2f
            );
            GoldCardBrush = MakeShared<FSlateRoundedBoxBrush>(
                FLinearColor(0.03f, 0.14f, 0.28f, 0.88f), 14.0f,
                FLinearColor(1.00f, 0.84f, 0.26f, 0.95f), 1.8f
            );
            GoldPillBrush = MakeShared<FSlateRoundedBoxBrush>(
                FLinearColor(0.10f, 0.14f, 0.22f, 0.92f), 8.0f,
                FLinearColor(1.00f, 0.84f, 0.26f, 0.95f), 1.2f
            );
            BiteBrush = MakeShared<FSlateRoundedBoxBrush>(
                FLinearColor(0.65f, 0.10f, 0.08f, 0.88f), 14.0f,
                FLinearColor(1.00f, 0.82f, 0.28f, 0.95f), 1.8f
            );

            auto MakeGlassCard = [&](TSharedRef<SWidget> Content, const FSlateBrush* Brush, float CornerR)
            {
                return SNew(SBorder)
                    .BorderImage(Brush)
                    .Padding(FMargin(0))
                    [
                        SNew(SBackgroundBlur)
                        .BlurStrength(8.0f)
                        .CornerRadius(FVector4(CornerR, CornerR, CornerR, CornerR))
                        .Padding(FMargin(14.0f, 10.0f))
                        [
                            Content
                        ]
                    ];
            };

            ChildSlot
            [
                SNew(SOverlay)

                // Top-Left: Player Card
                + SOverlay::Slot()
                .HAlign(HAlign_Left)
                .VAlign(VAlign_Top)
                .Padding(FMargin(14.0f, 14.0f, 0.0f, 0.0f))
                [
                    SNew(SBox).WidthOverride(248.0f)
                    [
                        MakeGlassCard(
                            SNew(SVerticalBox)
                            + SVerticalBox::Slot().AutoHeight()
                            [
                                SNew(SHorizontalBox)
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                                [
                                    SNew(SBorder)
                                    .BorderImage(BadgeBrush.Get())
                                    .Padding(FMargin(8.0f, 3.0f))
                                    [
                                        SNew(STextBlock)
                                        .Font(Bold12)
                                        .ColorAndOpacity(FLinearColor::White)
                                        .Text_Lambda([this]() { return FText::FromString(FString::Printf(TEXT("P%d"), View.PlayerIdx + 1)); })
                                    ]
                                ]
                                + SHorizontalBox::Slot().FillWidth(1.0f).VAlign(VAlign_Center).Padding(FMargin(10.0f, 0.0f))
                                [
                                    SNew(STextBlock)
                                    .Font(Bold14)
                                    .ColorAndOpacity(FLinearColor::White)
                                    .ShadowOffset(FVector2D(1.0f, 1.0f))
                                    .Text_Lambda([this]() { return FText::FromString(FString::Printf(TEXT("PLAYER %d"), View.PlayerIdx + 1)); })
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                                [
                                    SNew(SBorder)
                                    .BorderImage(CamPillBrush.Get())
                                    .Padding(FMargin(8.0f, 2.0f))
                                    [
                                        SNew(STextBlock)
                                        .Font(Reg11)
                                        .ColorAndOpacity(FLinearColor(0.88f, 0.96f, 1.0f, 1.0f))
                                        .Text_Lambda([this]() { return FText::FromString(View.CameraTag); })
                                    ]
                                ]
                            ]
                            + SVerticalBox::Slot().AutoHeight().Padding(FMargin(0.0f, 7.0f, 0.0f, 6.0f))
                            [
                                SNew(SBox).HeightOverride(1.0f)
                                [
                                    SNew(SBorder)
                                    .BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush"))
                                    .BorderBackgroundColor(FLinearColor(0.75f, 0.92f, 1.0f, 0.25f))
                                ]
                            ]
                            + SVerticalBox::Slot().AutoHeight()
                            [
                                SNew(SHorizontalBox)
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 6.0f, 0.0f))
                                [
                                    SNew(SFishingIconWidget).IconType(SFishingIconWidget::EIconType::Fish).Size(16.0f).Color(FLinearColor(0.80f, 0.94f, 1.0f, 1.0f))
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                                [
                                    SNew(STextBlock).Font(Reg11).ColorAndOpacity(FLinearColor(0.82f, 0.92f, 1.0f, 1.0f)).Text(FText::FromString(TEXT("FISH")))
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(7.0f, 0.0f, 14.0f, 0.0f))
                                [
                                    SNew(STextBlock)
                                    .Font(Bold12)
                                    .ColorAndOpacity(FLinearColor(1.0f, 0.86f, 0.24f, 1.0f))
                                    .Text_Lambda([this]() { return FText::AsNumber(View.FishCount); })
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 12.0f, 0.0f))
                                [
                                    SNew(SBox).WidthOverride(1.0f).HeightOverride(14.0f)
                                    [
                                        SNew(SBorder)
                                        .BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush"))
                                        .BorderBackgroundColor(FLinearColor(0.75f, 0.92f, 1.0f, 0.30f))
                                    ]
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                                [
                                    SNew(STextBlock).Font(Reg11).ColorAndOpacity(FLinearColor(0.82f, 0.92f, 1.0f, 1.0f)).Text(FText::FromString(TEXT("TOTAL")))
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(7.0f, 0.0f, 0.0f, 0.0f))
                                [
                                    SNew(STextBlock)
                                    .Font(Bold12)
                                    .ColorAndOpacity(FLinearColor::White)
                                    .Text_Lambda([this]() { return FText::FromString(FString::Printf(TEXT("%.1f kg"), View.TotalWeightKg)); })
                                ]
                            ],
                            CardBrush.Get(), 14.0f
                        )
                    ]
                ]

                // Top-Right: Status Pill
                + SOverlay::Slot()
                .HAlign(HAlign_Right)
                .VAlign(VAlign_Top)
                .Padding(FMargin(0.0f, 14.0f, 14.0f, 0.0f))
                [
                    MakeGlassCard(
                        SNew(SHorizontalBox)
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 8.0f, 0.0f))
                        [
                            SNew(SFishingIconWidget)
                            .IconType(SFishingIconWidget::EIconType::Dot)
                            .Size(12.0f)
                            .Color_Lambda([this]() { return FSlateColor(View.StatusDotColor); })
                        ]
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                        [
                            SNew(STextBlock)
                            .Font(Bold12)
                            .ColorAndOpacity(FLinearColor::White)
                            .Text_Lambda([this]() { return FText::FromString(View.StatusText); })
                        ]
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(10.0f, 0.0f, 0.0f, 0.0f))
                        [
                            SNew(SBorder)
                            .Visibility_Lambda([this]() { return View.bShowKeycap ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
                            .BorderImage(KeycapBrush.Get())
                            .Padding(FMargin(8.0f, 2.0f))
                            [
                                SNew(STextBlock)
                                .Font(Reg11)
                                .ColorAndOpacity(FLinearColor::White)
                                .Text_Lambda([this]() { return FText::FromString(View.ActionKey); })
                            ]
                        ],
                        CardBrush.Get(), 14.0f
                    )
                ]

                // Bottom-Left: Nautical Telemetry Pill
                + SOverlay::Slot()
                .HAlign(HAlign_Left)
                .VAlign(VAlign_Bottom)
                .Padding(FMargin(14.0f, 0.0f, 0.0f, 14.0f))
                [
                    MakeGlassCard(
                        SNew(SHorizontalBox)
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 6.0f, 0.0f))
                        [
                            SNew(SFishingIconWidget).IconType(SFishingIconWidget::EIconType::Wave).Size(15.0f).Color(FLinearColor(0.75f, 0.94f, 1.0f, 1.0f))
                        ]
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                        [
                            SNew(STextBlock).Font(Reg11).ColorAndOpacity(FLinearColor(0.80f, 0.92f, 1.0f, 1.0f)).Text(FText::FromString(TEXT("DEPTH")))
                        ]
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(6.0f, 0.0f, 12.0f, 0.0f))
                        [
                            SNew(STextBlock)
                            .Font(Bold12)
                            .ColorAndOpacity(FLinearColor::White)
                            .Text_Lambda([this]() { return FText::FromString(FString::Printf(TEXT("%.1fm"), View.DepthM)); })
                        ]
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 10.0f, 0.0f))
                        [
                            SNew(SBox).WidthOverride(1.0f).HeightOverride(14.0f)
                            [
                                SNew(SBorder)
                                .BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush"))
                                .BorderBackgroundColor(FLinearColor(0.75f, 0.92f, 1.0f, 0.30f))
                            ]
                        ]
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 6.0f, 0.0f))
                        [
                            SNew(SFishingIconWidget).IconType(SFishingIconWidget::EIconType::Compass).Size(14.0f).Color(FLinearColor(0.32f, 0.88f, 1.0f, 1.0f))
                        ]
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                        [
                            SNew(STextBlock).Font(Reg11).ColorAndOpacity(FLinearColor(0.80f, 0.92f, 1.0f, 1.0f)).Text(FText::FromString(TEXT("HDG")))
                        ]
                        + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(6.0f, 0.0f, 0.0f, 0.0f))
                        [
                            SNew(STextBlock)
                            .Font(Bold12)
                            .ColorAndOpacity(FLinearColor(0.32f, 0.88f, 1.0f, 1.0f))
                            .Text_Lambda([this]() { return FText::FromString(View.Heading); })
                        ],
                        CardBrush.Get(), 14.0f
                    )
                ]

                // Bottom-Center: Fighting Mini-Game Deck (LINE TENSION + Timing Bar + Progress)
                + SOverlay::Slot()
                .HAlign(HAlign_Center)
                .VAlign(VAlign_Bottom)
                .Padding(FMargin(0.0f, 0.0f, 0.0f, 62.0f))
                [
                    SNew(SBox)
                    .WidthOverride(400.0f)
                    .Visibility_Lambda([this]() { return (View.State == EFishingState::FIGHTING) ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
                    [
                        MakeGlassCard(
                            SNew(SVerticalBox)
                            + SVerticalBox::Slot().AutoHeight().Padding(FMargin(0.0f, 0.0f, 0.0f, 6.0f))
                            [
                                SNew(SHorizontalBox)
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 8.0f, 0.0f))
                                [
                                    SNew(SFishingIconWidget).IconType(SFishingIconWidget::EIconType::Fish).Size(18.0f).Color(FLinearColor(0.80f, 0.94f, 1.0f, 1.0f))
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                                [
                                    SNew(STextBlock).Font(Bold12).ColorAndOpacity(FLinearColor::White).Text(FText::FromString(TEXT("LINE TENSION")))
                                ]
                                + SHorizontalBox::Slot().FillWidth(1.0f).HAlign(HAlign_Center).VAlign(VAlign_Center)
                                [
                                    SNew(STextBlock)
                                    .Font(Bold16)
                                    .ColorAndOpacity_Lambda([this]()
                                    {
                                        return FSlateColor(View.Tension > 0.72f ? FLinearColor(1.0f, 0.30f, 0.22f, 1.0f) : FLinearColor(0.28f, 0.88f, 1.0f, 1.0f));
                                    })
                                    .Text_Lambda([this]() { return FText::FromString(FString::Printf(TEXT("%d%%"), FMath::RoundToInt(View.Tension * 100.0f))); })
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 8.0f, 0.0f))
                                [
                                    SNew(SBox).WidthOverride(1.0f).HeightOverride(14.0f)
                                    [
                                        SNew(SBorder)
                                        .BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush"))
                                        .BorderBackgroundColor(FLinearColor(0.75f, 0.92f, 1.0f, 0.35f))
                                    ]
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                                [
                                    SNew(STextBlock).Font(Bold12).ColorAndOpacity(FLinearColor(1.0f, 0.86f, 0.24f, 1.0f)).Text(FText::FromString(TEXT("PULLS")))
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(6.0f, 0.0f))
                                [
                                    SNew(STextBlock)
                                    .Font(Bold14)
                                    .ColorAndOpacity(FLinearColor::White)
                                    .Text_Lambda([this]() { return FText::AsNumber(View.PullsRemaining); })
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                                [
                                    SNew(SFishingIconWidget).IconType(SFishingIconWidget::EIconType::Hook).Size(17.0f).Color(FLinearColor(0.76f, 0.92f, 1.0f, 1.0f))
                                ]
                            ]
                            + SVerticalBox::Slot().AutoHeight()
                            [
                                SNew(SFishingTimingBar).State(&View)
                            ],
                            CardBrush.Get(), 14.0f
                        )
                    ]
                ]

                // Center-Top: Pulsing BITE! Callout
                + SOverlay::Slot()
                .HAlign(HAlign_Center)
                .VAlign(VAlign_Top)
                .Padding(FMargin(0.0f, 112.0f, 0.0f, 0.0f))
                [
                    SNew(SBox)
                    .Visibility_Lambda([this]() { return (View.State == EFishingState::BITE) ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
                    [
                        MakeGlassCard(
                            SNew(SHorizontalBox)
                            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 10.0f, 0.0f))
                            [
                                SNew(SFishingIconWidget).IconType(SFishingIconWidget::EIconType::Fish).Size(20.0f).Color(FLinearColor(1.0f, 0.86f, 0.24f, 1.0f))
                            ]
                            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                            [
                                SNew(STextBlock).Font(Bold16).ColorAndOpacity(FLinearColor::White).Text(FText::FromString(TEXT("FISH ON!")))
                            ]
                            + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(14.0f, 0.0f, 0.0f, 0.0f))
                            [
                                SNew(SBorder)
                                .BorderImage(KeycapBrush.Get())
                                .Padding(FMargin(10.0f, 3.0f))
                                [
                                    SNew(STextBlock).Font(Bold12).ColorAndOpacity(FLinearColor(1.0f, 0.86f, 0.24f, 1.0f)).Text_Lambda([this]() { return FText::FromString(View.ActionKey); })
                                ]
                            ],
                            BiteBrush.Get(), 14.0f
                        )
                    ]
                ]

                // Bottom-Center: Sleek Catch Toast (NEVER covers the celebrating character's face!)
                + SOverlay::Slot()
                .HAlign(HAlign_Center)
                .VAlign(VAlign_Bottom)
                .Padding(FMargin(0.0f, 0.0f, 0.0f, 62.0f))
                [
                    SNew(SBox)
                    .WidthOverride(340.0f)
                    .Visibility_Lambda([this]() { return (View.State == EFishingState::SUCCESS) ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
                    [
                        MakeGlassCard(
                            SNew(SVerticalBox)
                            + SVerticalBox::Slot().AutoHeight()
                            [
                                SNew(SHorizontalBox)
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center).Padding(FMargin(0.0f, 0.0f, 8.0f, 0.0f))
                                [
                                    SNew(SFishingIconWidget).IconType(SFishingIconWidget::EIconType::Fish).Size(20.0f).Color(FLinearColor(1.0f, 0.86f, 0.24f, 1.0f))
                                ]
                                + SHorizontalBox::Slot().FillWidth(1.0f).VAlign(VAlign_Center)
                                [
                                    SNew(STextBlock)
                                    .Font(Bold16)
                                    .ColorAndOpacity(FLinearColor::White)
                                    .ShadowOffset(FVector2D(1.0f, 1.0f))
                                    .Text_Lambda([this]() { return FText::FromString(View.CatchFishName); })
                                ]
                                + SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
                                [
                                    SNew(SBorder)
                                    .BorderImage(GoldPillBrush.Get())
                                    .Padding(FMargin(10.0f, 3.0f))
                                    [
                                        SNew(STextBlock)
                                        .Font(Bold12)
                                        .ColorAndOpacity(FLinearColor(1.0f, 0.86f, 0.24f, 1.0f))
                                        .Text_Lambda([this]() { return FText::FromString(FString::Printf(TEXT("%.1f kg"), View.CatchWeightKg)); })
                                    ]
                                ]
                            ]
                            + SVerticalBox::Slot().AutoHeight().Padding(FMargin(0.0f, 6.0f, 0.0f, 5.0f))
                            [
                                SNew(SBox).HeightOverride(1.0f)
                                [
                                    SNew(SBorder)
                                    .BorderImage(FCoreStyle::Get().GetBrush("WhiteBrush"))
                                    .BorderBackgroundColor(FLinearColor(1.0f, 0.86f, 0.24f, 0.30f))
                                ]
                            ]
                            + SVerticalBox::Slot().AutoHeight()
                            [
                                SNew(STextBlock)
                                .Font(Bold12)
                                .ColorAndOpacity(FLinearColor(0.28f, 0.96f, 0.64f, 1.0f))
                                .Text_Lambda([this]() { return FText::FromString(View.CatchReward); })
                            ],
                            GoldCardBrush.Get(), 14.0f
                        )
                    ]
                ]
            ];
        }

    private:
        TSharedPtr<FSlateRoundedBoxBrush> CardBrush;
        TSharedPtr<FSlateRoundedBoxBrush> BadgeBrush;
        TSharedPtr<FSlateRoundedBoxBrush> CamPillBrush;
        TSharedPtr<FSlateRoundedBoxBrush> KeycapBrush;
        TSharedPtr<FSlateRoundedBoxBrush> GoldCardBrush;
        TSharedPtr<FSlateRoundedBoxBrush> GoldPillBrush;
        TSharedPtr<FSlateRoundedBoxBrush> BiteBrush;
    };

    TMap<TWeakObjectPtr<const AFishingHUD>, TSharedPtr<SFishingSlateHUD>> GSlateHUDs;
}

void AFishingHUD::DrawHUD()
{
    Super::DrawHUD();

    if (!Canvas || !GEngine)
    {
        return;
    }

    const AFishingPlayerController* PC = Cast<AFishingPlayerController>(GetOwningPlayerController());
    const AFishingCharacter* Char = PC ? Cast<AFishingCharacter>(PC->GetPawn()) : nullptr;
    if (!PC || !Char)
    {
        return;
    }

    const UFishingComponent* Fishing = Char->GetFishingComponent();
    if (!Fishing)
    {
        return;
    }

    // Lazily mount the frosted-glass Slate HUD strictly inside this player's split-screen viewport
    TSharedPtr<SFishingSlateHUD>& SlateHUD = GSlateHUDs.FindOrAdd(this);
    if (!SlateHUD.IsValid())
    {
        for (auto It = GSlateHUDs.CreateIterator(); It; ++It)
        {
            if (!It.Key().IsValid())
            {
                if (GEngine->GameViewport && It.Value().IsValid())
                {
                    GEngine->GameViewport->RemoveViewportWidgetContent(It.Value().ToSharedRef());
                }
                It.RemoveCurrent();
            }
        }
        if (ULocalPlayer* LP = PC->GetLocalPlayer())
        {
            if (GEngine->GameViewport)
            {
                SlateHUD = SNew(SFishingSlateHUD);
                GEngine->GameViewport->AddViewportWidgetForPlayer(LP, SlateHUD.ToSharedRef(), 10);
            }
        }
    }

    // Populate live state for Slate bindings
    if (SlateHUD.IsValid())
    {
        FHUDViewState& V = SlateHUD->View;
        V.PlayerIdx = PC->GetLocalPlayerIndex();
        V.CameraTag = (Char->GetCameraMode() == EFishingCameraMode::FirstPerson) ? TEXT("1P") : TEXT("3P");
        if (const AFishingPlayerState* PS = PC->GetPlayerState<AFishingPlayerState>())
        {
            V.FishCount = PS->CatchCount;
            V.TotalWeightKg = PS->TotalWeightKg;
        }
        V.State = Fishing->GetState();
        V.bRoundCompleted = Fishing->IsRoundCompleted();
        V.ActionKey = (V.PlayerIdx == 0) ? TEXT("SPACE") : TEXT("ENTER");
        V.TimeSec = GetWorld() ? GetWorld()->GetTimeSeconds() : 0.0f;

        const FLinearColor Accent = (V.PlayerIdx == 0)
            ? FLinearColor(0.20f, 0.80f, 1.00f, 1.0f)
            : FLinearColor(0.22f, 0.94f, 0.64f, 1.0f);

        V.bShowKeycap = false;
        if (V.bRoundCompleted && V.State == EFishingState::IDLE)
        {
            V.StatusText = TEXT("ROUND COMPLETE");
            V.StatusDotColor = FLinearColor(0.75f, 0.92f, 1.0f, 1.0f);
        }
        else if (V.State == EFishingState::IDLE)
        {
            V.StatusText = TEXT("READY TO CAST");
            V.StatusDotColor = Accent;
            V.bShowKeycap = true;
        }
        else if (V.State == EFishingState::CASTING)
        {
            V.StatusText = TEXT("CASTING...");
            V.StatusDotColor = Accent;
        }
        else if (V.State == EFishingState::WAITING)
        {
            V.StatusText = TEXT("WAITING FOR BITE");
            V.StatusDotColor = FLinearColor(1.0f, 0.82f, 0.28f, 1.0f);
        }
        else if (V.State == EFishingState::BITE)
        {
            V.StatusText = TEXT("STRIKE NOW!");
            V.StatusDotColor = FLinearColor(1.0f, 0.30f, 0.22f, 1.0f);
            V.bShowKeycap = true;
        }
        else if (V.State == EFishingState::FIGHTING)
        {
            V.StatusText = TEXT("REEL IN ZONE");
            V.StatusDotColor = FLinearColor(0.22f, 0.94f, 0.56f, 1.0f);
            V.bShowKeycap = true;
        }
        else if (V.State == EFishingState::CATCHING)
        {
            V.StatusText = TEXT("LANDING FISH...");
            V.StatusDotColor = FLinearColor(1.0f, 0.86f, 0.24f, 1.0f);
        }
        else if (V.State == EFishingState::SUCCESS)
        {
            V.StatusText = TEXT("NICE CATCH!");
            V.StatusDotColor = FLinearColor(1.0f, 0.86f, 0.24f, 1.0f);
        }

        const FVector Loc = Char->GetActorLocation();
        const float DistFromShore = FVector2D(Loc.X + 400.0f, Loc.Y).Size() * 0.01f;
        V.DepthM = FMath::Clamp(4.5f + DistFromShore * 0.45f, 3.2f, 48.0f);
        const float YawNorm = FMath::Fmod(PC->GetControlRotation().Yaw + 360.0f, 360.0f);
        static const TCHAR* CompassDirs[8] = { TEXT("E"), TEXT("SE"), TEXT("S"), TEXT("SW"), TEXT("W"), TEXT("NW"), TEXT("N"), TEXT("NE") };
        V.Heading = CompassDirs[FMath::RoundToInt(YawNorm / 45.0f) % 8];

        if (const UFishingLineComponent* Line = Char->GetLineComponent())
        {
            V.Tension = Line->Tension;
        }
        V.TimingPos = FMath::Clamp(Fishing->GetTimingBarPos(), 0.0f, 1.0f);
        const float ZC = Fishing->GetTimingZoneCenter();
        const float ZH = Fishing->GetTimingZoneWidth() * 0.5f;
        V.ZoneStart = FMath::Clamp(ZC - ZH, 0.0f, 1.0f);
        V.ZoneEnd = FMath::Clamp(ZC + ZH, 0.0f, 1.0f);
        V.FightProgress = FMath::Clamp(Fishing->GetFightProgress(), 0.0f, 1.0f);
        V.PullsRemaining = Fishing->GetPullsRemaining();

        if (V.State == EFishingState::SUCCESS)
        {
            const FCaughtFishRecord Fish = Fishing->GetActiveFishRecord();
            V.CatchFishName = Fish.DisplayName.ToString();
            V.CatchWeightKg = Fish.WeightKg;
            FString RewardStr = Fishing->GetLockedRewardLabel().ToString();
            if (RewardStr.Contains(TEXT("PLACEHOLDER"), ESearchCase::IgnoreCase))
            {
                RewardStr = TEXT("TROPHY UNLOCKED  •  ROUND COMPLETE");
            }
            V.CatchReward = RewardStr;
        }
    }

    // Draw curved 3D fishing line in world-projected HUD space
    const UFishingLineComponent* Line = Char->GetLineComponent();
    if (Line && Line->bLineCast)
    {
        const FVector RodTipWS = Char->GetRodTipWorldLocation();
        const FVector BobWS = Char->GetBobberWorldLocation();
        const FLinearColor LineCol = (Line->Tension > 0.75f)
            ? FLinearColor(1.0f, 0.30f, 0.22f, 0.95f)
            : FLinearColor(0.96f, 0.99f, 1.0f, 0.90f);

        const float Sag = (Fishing->GetState() == EFishingState::FIGHTING) ? 14.0f : 48.0f;
        const int32 Segs = 16;
        FVector PrevPt = Project(RodTipWS);
        for (int32 s = 1; s <= Segs; ++s)
        {
            const float Alpha = static_cast<float>(s) / Segs;
            FVector PtWS = FMath::Lerp(RodTipWS, BobWS, Alpha);
            PtWS.Z -= 4.0f * Sag * Alpha * (1.0f - Alpha);
            const FVector CurPt = Project(PtWS);
            if (PrevPt.Z > 0.0f && CurPt.Z > 0.0f)
            {
                DrawLine(PrevPt.X, PrevPt.Y, CurPt.X, CurPt.Y, LineCol, 2.0f);
            }
            PrevPt = CurPt;
        }
    }
}

FString AFishingHUD::GetStateLabel(uint8 StateValue)
{
    switch (static_cast<EFishingState>(StateValue))
    {
    case EFishingState::IDLE:     return TEXT("READY TO CAST");
    case EFishingState::CASTING:  return TEXT("CASTING...");
    case EFishingState::WAITING:  return TEXT("WAITING FOR BITE");
    case EFishingState::BITE:     return TEXT("STRIKE NOW!");
    case EFishingState::FIGHTING: return TEXT("REEL IN ZONE");
    case EFishingState::CATCHING: return TEXT("LANDING FISH...");
    case EFishingState::SUCCESS:  return TEXT("NICE CATCH!");
    default:                      return TEXT("FISHING");
    }
}
